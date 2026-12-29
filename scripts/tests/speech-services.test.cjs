const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadService(file, name) {
  const source = fs.readFileSync(path.join(__dirname, '../../src/app/services', file.startsWith('tf-') ? 'tensorflow' : '', file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true,
    },
  }).outputText;
  const module = { exports: {} };
  const localRequire = id => id === '@angular/core'
    ? { Injectable: () => target => target }
    : require(id);
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports[name];
}

const Training = loadService('tf-speech-training.service.ts', 'TFSpeechTrainingService');
const Recognition = loadService('tf-speech-recognition.service.ts', 'TFSpeechRecognitionService');
const Engine = loadService('wake-word-engine.ts', 'WakeWordEngine');
const Capture = loadService('tf-speech-capture.service.ts', 'TFSpeechCaptureService');

function fakeRecognizer() {
  const counts = {};
  let listening = false;
  let callback;
  const calls = [];
  const model = {
    params: () => ({ fftSize: 4, sampleRateHz: 4 }),
    modelInputShape: () => [null, 2, 2, 1],
    ensureModelLoaded: async () => { calls.push('load'); },
    createTransfer: () => model,
    isDatasetEmpty: () => Object.keys(counts).length === 0,
    countExamples: () => ({ ...counts }),
    collectExample: async label => { counts[label] = (counts[label] || 0) + 1; },
    loadExamples: examples => {
      for (const example of examples) counts[example.label] = (counts[example.label] || 0) + 1;
    },
    recognize: async input => {
      if (model.nextWindows) return { scores: model.nextWindows.map(scores => Float32Array.from(scores)) };
      const scores = Float32Array.from(model.nextScores || [0.05, 0.95]);
      return { scores: input.shape[0] === 1 ? scores : Array.from({ length: input.shape[0] }, () => scores) };
    },
    train: async config => { calls.push(['train', config]); },
    save: async url => { calls.push(['save', url]); },
    getMetadata: () => ({ wordLabels: ['noise', 'wake_word'] }),
    wordLabels: () => Object.keys(counts).length ? Object.keys(counts).sort() : ['noise', 'wake_word'],
    isListening: () => listening,
    listen: async (fn, options) => { callback = fn; listening = true; calls.push(['listen', options]); },
    stopListening: async () => { listening = false; calls.push('stop'); },
  };
  return { model, calls, emit: async scores => callback({ scores: Float32Array.from(scores) }) };
}

function installWindow(t, model) {
  const previous = global.window;
  class Dataset {
    examples = [];
    addExample(example) { this.examples.push(example); }
    serialize() { return this.examples; }
  }
  global.window = {
    tf: { ready: async () => {}, tensor4d: (data, shape) => ({ data, shape, dispose() {} }) },
    speechCommands: { create: () => model, Dataset, utils: { normalizeFloat32Array: data => data } },
  };
  t.after(() => { global.window = previous; });
}

function makeTraining(capture = {}) {
  return new Training({
    capture: capture.capture || (async (_, hooks) => {
      await hooks?.onReady?.();
      if (hooks?.signal?.aborted) throw new Error('Cancelled');
      hooks?.onStart?.();
      return { data: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8]), frameSize: 2 };
    }),
  });
}

async function validate(service, model) {
  for (const [label, scores] of [['noise', [0.98, 0.02]], ['wake_word', [0.02, 0.98]]]) {
    model.nextScores = scores;
    for (let i = 0; i < 3; i++) await service.testSample(label);
  }
}

test('validation accepts a 75% confidence threshold and rejects invalid values', async t => {
  const { model } = fakeRecognizer();
  installWindow(t, model);
  const service = makeTraining();
  await service.initialize({ modelName: 'test', minimumExamples: 1, epochs: 1, durationSec: 1 });
  service.setValidationConfidence(0.75);
  assert.equal(service.validation.confidenceThreshold, 0.75);
  assert.throws(() => service.setValidationConfidence(-0.1), /confidence/);
  assert.throws(() => service.setValidationConfidence(1.1), /confidence/);
});

test('cancelling a pending microphone prompt stops a stream granted later', async t => {
  const previous = Object.getOwnPropertyDescriptor(global, 'navigator');
  let grant;
  let stopped = false;
  Object.defineProperty(global, 'navigator', { configurable: true, value: {
    mediaDevices: { getUserMedia: () => new Promise(resolve => { grant = resolve; }) },
  } });
  t.after(() => {
    if (previous) Object.defineProperty(global, 'navigator', previous);
    else delete global.navigator;
  });
  const controller = new AbortController();
  const pending = new Capture().capture(
    { sampleRateHz: 1000, fftSize: 4, frameSize: 2, minimumFrames: 2, durationSec: 0.02 },
    { signal: controller.signal },
  );
  controller.abort();
  await assert.rejects(pending, /cancelled/);
  grant({ getTracks: () => [{ stop: () => { stopped = true; } }] });
  await Promise.resolve();
  assert.equal(stopped, true);
});

test('training validates labels, tracks samples and invalidates trained state', async t => {
  const { model, calls } = fakeRecognizer();
  installWindow(t, model);
  const service = makeTraining();
  const config = { modelName: 'test', minimumExamples: 1, epochs: 2, durationSec: 1, requiredLabels: ['word', 'noise'] };
  await service.initialize(config);
  await service.initialize({ ...config });
  assert.deepEqual(calls, ['load']);
  await assert.rejects(service.trainModel(), /samples/);
  await service.recordSample('word');
  await service.recordSample('noise');
  await service.trainModel();
  assert.equal(service.canTest, true);
  assert.equal(service.canExportModel, false);
  assert.deepEqual(calls.at(-1), ['train', { epochs: 2 }]);
  await service.recordSample('word');
  assert.equal(service.canExportModel, false);
  await assert.rejects(service.exportModel(), /Train the model/);
});

test('recognition maps scores and serializes start and stop', async t => {
  const { model, calls, emit } = fakeRecognizer();
  installWindow(t, model);
  const service = new Recognition();
  await service.loadModel({ modelUrl: 'model', metadataUrl: 'metadata' });
  await service.warmUp();
  let result;
  await Promise.all([
    service.recognize(value => { result = value; }),
    service.recognize(() => assert.fail('duplicate listener')),
  ]);
  await emit([0.05, 0.95]);
  assert.equal(result.label, 'wake_word');
  assert.ok(result.confidence > 0.9);
  assert.ok(result.scores.wake_word > 0.9);
  await service.stop();
  await service.stop();
  assert.equal(service.isRecognizing, false);
  assert.equal(calls.filter(call => call === 'stop').length, 1);
});

test('training exports model files and metadata', async t => {
  const { model, calls } = fakeRecognizer();
  installWindow(t, model);
  let blob;
  let clicked = false;
  let removed = false;
  const link = { click: () => { clicked = true; }, remove: () => { removed = true; } };
  const previousDocument = global.document;
  const createObjectURL = URL.createObjectURL;
  global.document = { createElement: () => link, body: { appendChild: () => {} } };
  URL.createObjectURL = value => { blob = value; return createObjectURL(value); };
  t.after(() => { global.document = previousDocument; URL.createObjectURL = createObjectURL; });
  const service = makeTraining();
  await service.initialize({ modelName: 'test-model', minimumExamples: 1, epochs: 1, durationSec: 1 });
  await service.recordSample('noise');
  await service.recordSample('wake_word');
  await service.trainModel();
  await assert.rejects(service.exportModel(), /validation tests/);
  await service.exportModel({ allowUnvalidated: true });
  assert.deepEqual(calls.at(-1), ['save', 'downloads://test-model']);
  assert.equal(service.canExportModel, false);
  await validate(service, model);
  await service.exportModel();
  assert.deepEqual(calls.at(-1), ['save', 'downloads://test-model']);
  assert.equal(link.download, 'metadata.json');
  assert.equal(clicked && removed, true);
  assert.deepEqual(JSON.parse(await blob.text()), { wordLabels: ['noise', 'wake_word'] });
});

test('training settings retain samples and tests do not change the dataset', async t => {
  const { model, calls } = fakeRecognizer();
  installWindow(t, model);
  model.nextScores = [0.1, 0.9];
  const service = makeTraining();
  await service.initialize({ modelName: 'test', minimumExamples: 1, epochs: 2, durationSec: 1 });
  await assert.rejects(service.testSample('wake_word'), /Train the model/);
  await service.recordSample('noise');
  await service.recordSample('wake_word');
  service.updateSettings({ minimumExamples: 1, epochs: 4, durationSec: 2 });
  await service.trainModel();
  assert.deepEqual(calls.at(-1), ['train', { epochs: 4 }]);
  const before = model.countExamples();
  const match = await service.testSample('wake_word');
  assert.equal(match.matches, true);
  assert.ok(match.confidence > 0.89);
  const mismatch = await service.testSample('noise');
  assert.equal(mismatch.matches, false);
  assert.ok(mismatch.expectedConfidence < 0.11);
  assert.deepEqual(model.countExamples(), before);
  assert.equal(service.canTest, true);
  await assert.rejects(service.testSample('unknown'), /expected label/);
  assert.throws(() => service.updateSettings({ minimumExamples: 0, epochs: 1, durationSec: 1 }), /positive/);
});

test('testing blocks concurrent recording and preserves the model on failure', async t => {
  const { model } = fakeRecognizer();
  installWindow(t, model);
  let rejectTest;
  let failCapture = false;
  const service = makeTraining({ capture: async () => {
    if (failCapture) return new Promise((_, reject) => { rejectTest = reject; });
    return { data: Float32Array.from([1, 2, 3, 4]), frameSize: 2 };
  } });
  await service.initialize({ modelName: 'test', minimumExamples: 1, epochs: 1, durationSec: 1 });
  await service.recordSample('noise');
  await service.recordSample('wake_word');
  await service.trainModel();
  failCapture = true;
  const pending = service.testSample('wake_word');
  await assert.rejects(service.recordSample('noise'), /busy/);
  rejectTest(new Error('Microphone unavailable'));
  await assert.rejects(pending, /Microphone unavailable/);
  assert.equal(service.canTest, true);
});

test('validation gates export per class and resets after retraining', async t => {
  const { model } = fakeRecognizer();
  installWindow(t, model);
  const service = makeTraining();
  await service.initialize({ modelName: 'test', minimumExamples: 1, epochs: 1, durationSec: 1 });
  await service.recordSample('noise');
  await service.recordSample('wake_word');
  await service.trainModel();
  model.nextScores = [0.98, 0.02];
  for (let i = 0; i < 3; i++) await service.testSample('noise');
  assert.equal(service.canExportModel, false);
  model.nextScores = [0.3, 0.7];
  for (let i = 0; i < 3; i++) await service.testSample('wake_word');
  assert.equal(service.validation.accuracyByLabel.wake_word, 0);
  await assert.rejects(service.exportModel(), /validation tests/);
  service.clearTests();
  await validate(service, model);
  assert.equal(service.canExportModel, true);
  await service.trainModel();
  assert.equal(service.canExportModel, false);
  assert.equal(service.testResults.length, 0);
});

test('validation detects target predictions in any overlapping window', async t => {
  const { model } = fakeRecognizer();
  installWindow(t, model);
  const service = makeTraining();
  await service.initialize({
    modelName: 'test', minimumExamples: 1, epochs: 1, durationSec: 1,
    requiredLabels: ['noise', 'wake_word'], targetLabel: 'wake_word',
  });
  await service.recordSample('noise');
  await service.recordSample('wake_word');
  await service.trainModel();
  model.nextWindows = [[0.99, 0.01], [0.02, 0.98], [0.8, 0.2]];
  const result = await service.testSample('noise');
  assert.equal(result.predictedLabel, 'wake_word');
  assert.equal(result.matches, false);
  assert.equal(service.canExportModel, false);
});

test('capture connects only after readiness and releases microphone on cancellation', async t => {
  const previousNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
  const previousContext = global.AudioContext;
  const previousDocument = global.document;
  const events = [];
  Object.defineProperty(global, 'navigator', { configurable: true, value: {
    mediaDevices: { getUserMedia: async () => ({
      getTracks: () => [{ stop: () => events.push('stop') }],
    }) },
  } });
  global.document = { hidden: false };
  global.AudioContext = class {
    sampleRate = 1000;
    state = 'running';
    async resume() {}
    createMediaStreamSource() {
      return { connect: () => events.push('connect'), disconnect: () => events.push('disconnect') };
    }
    createAnalyser() {
      return { minDecibels: -100, getFloatFrequencyData: data => data.fill(-20), disconnect() {} };
    }
    async close() { this.state = 'closed'; events.push('close'); }
  };
  t.after(() => {
    if (previousNavigator) Object.defineProperty(global, 'navigator', previousNavigator);
    else delete global.navigator;
    global.AudioContext = previousContext;
    global.document = previousDocument;
  });
  const capture = new Capture();
  const config = { sampleRateHz: 1000, fftSize: 4, frameSize: 2, minimumFrames: 2, durationSec: 0.02 };
  const sample = await capture.capture(config, {
    onReady: async () => { events.push('ready'); assert.equal(events.includes('connect'), false); },
    onStart: () => events.push('start'),
  });
  assert.deepEqual(events.slice(0, 3), ['ready', 'connect', 'start']);
  assert.equal(sample.data.length, 10);
  assert.deepEqual(events.slice(-3), ['disconnect', 'stop', 'close']);
  const previousPerformance = global.performance;
  let elapsed = 0;
  try {
    global.performance = { now: () => (elapsed += 200) };
    const delayed = await capture.capture(config);
    assert.equal(delayed.data.length, 10);
  } finally {
    global.performance = previousPerformance;
  }
  events.length = 0;
  const controller = new AbortController();
  await assert.rejects(capture.capture(config, {
    signal: controller.signal, onStart: () => controller.abort(),
  }), /cancelled/);
  assert.ok(events.includes('stop'));
  assert.ok(events.includes('close'));
});

test('real TensorFlow transfer training and offline test use compatible tensor shapes', async t => {
  const tf = require('@tensorflow/tfjs');
  const speechCommands = require('@tensorflow-models/speech-commands');
  await tf.ready();
  const base = tf.sequential();
  base.add(tf.layers.flatten({ inputShape: [4, 2, 1] }));
  base.add(tf.layers.dense({ units: 4, activation: 'relu' }));
  base.add(tf.layers.dense({ units: 2, activation: 'softmax' }));
  let artifacts;
  await base.save(tf.io.withSaveHandler(async value => {
    artifacts = value;
    return { modelArtifactsInfo: tf.io.getModelArtifactsInfoForJSON(value) };
  }));
  const previous = global.window;
  global.window = { tf, speechCommands: {
    ...speechCommands,
    create: () => speechCommands.create('BROWSER_FFT', undefined, artifacts, {
      wordLabels: ['a', 'b'], tfjsSpeechCommandsVersion: '0.5.4',
    }),
  } };
  t.after(() => { global.window = previous; base.dispose(); });
  const service = new Training({ capture: async () => ({
    data: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8]), frameSize: 2,
  }) });
  await service.initialize({
    modelName: 'integration', minimumExamples: 1, epochs: 1, durationSec: 1, targetLabel: 'first',
  });
  await service.recordSample('first');
  await service.recordSample('second');
  await service.trainModel();
  const result = await service.testSample('first');
  assert.ok(Number.isFinite(result.confidence));
  assert.ok(['first', 'second'].includes(result.predictedLabel));
  assert.equal(service.canExportModel, false);
});

test('engine stops capture before emitting a thresholded detection and can resume', async t => {
  const { model, emit } = fakeRecognizer();
  installWindow(t, model);
  const previous = global.document;
  global.document = { baseURI: 'https://example.test/app/' };
  t.after(() => { global.document = previous; });
  const recognition = new Recognition();
  const engine = new Engine(recognition);
  let detections = 0;
  let resolveDetection;
  const detected = new Promise(resolve => { resolveDetection = resolve; });
  engine.wakeWordDetected$.subscribe(() => {
    assert.equal(recognition.isRecognizing, false);
    detections++;
    resolveDetection();
  });
  await engine.start();
  await emit([0.15, 0.85]);
  assert.equal(detections, 0);
  await emit([0.05, 0.95]);
  await detected;
  assert.equal(detections, 1);
  await engine.resume();
  assert.equal(recognition.isRecognizing, true);
  await engine.stop();
  assert.equal(recognition.isRecognizing, false);
});

test('engine loads the mobile model folder for mobile user agents', async t => {
  const previousDocument = global.document;
  const previousNavigator = Object.getOwnPropertyDescriptor(global, 'navigator');
  global.document = { baseURI: 'https://example.test/app/' };
  Object.defineProperty(global, 'navigator', { configurable: true, value: {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    maxTouchPoints: 1,
  } });
  t.after(() => {
    global.document = previousDocument;
    if (previousNavigator) Object.defineProperty(global, 'navigator', previousNavigator);
    else delete global.navigator;
  });
  let loadedConfig;
  const recognition = {
    loadModel: async config => { loadedConfig = config; },
    warmUp: async () => {},
  };
  await new Engine(recognition).initialize();
  assert.equal(loadedConfig.modelUrl, 'https://example.test/app/assets/wake-word/mobile/model.json');
  assert.equal(loadedConfig.metadataUrl, 'https://example.test/app/assets/wake-word/mobile/metadata.json');
});

test('stopping during model loading prevents a late microphone start', async t => {
  const { model, calls } = fakeRecognizer();
  let finishLoading;
  model.ensureModelLoaded = () => new Promise(resolve => { finishLoading = resolve; });
  installWindow(t, model);
  const previous = global.document;
  global.document = { baseURI: 'https://example.test/' };
  t.after(() => { global.document = previous; });
  const engine = new Engine(new Recognition());
  const start = engine.start();
  while (!finishLoading) await new Promise(resolve => setImmediate(resolve));
  const stop = engine.stop();
  finishLoading();
  // warmUp calls ensureModelLoaded again.
  await Promise.resolve();
  model.ensureModelLoaded = async () => {};
  finishLoading();
  await Promise.all([start, stop]);
  assert.equal(calls.some(call => Array.isArray(call) && call[0] === 'listen'), false);
});
