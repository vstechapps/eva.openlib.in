class EvaAudioCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const processorOptions = options.processorOptions || {};
    this.chunkSize = processorOptions.chunkSize || 4096;
    this.maxSamples = processorOptions.maxSamples || sampleRate * 300;
    this.samplesCaptured = 0;
    this.offset = 0;
    this.buffer = new Float32Array(this.chunkSize);
    this.limitReached = false;

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === 'flush') {
        this.flushChunk();
        this.port.postMessage({ type: 'flushed' });
      }
    };
  }

  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    if (input && !this.limitReached) {
      const remaining = this.maxSamples - this.samplesCaptured;
      const sampleLength = Math.min(input.length, remaining);
      for (let index = 0; index < sampleLength; index += 1) {
        this.buffer[this.offset] = input[index];
        this.offset += 1;
        this.samplesCaptured += 1;
        if (this.offset === this.chunkSize) {
          this.flushChunk();
        }
      }
      if (this.samplesCaptured >= this.maxSamples) {
        this.flushChunk();
        this.limitReached = true;
        this.port.postMessage({ type: 'limitReached' });
      }
    }

    for (const output of outputs[0] || []) {
      output.fill(0);
    }
    return true;
  }

  flushChunk() {
    if (this.offset === 0) {
      return;
    }
    const samples = this.buffer.slice(0, this.offset);
    this.port.postMessage({ type: 'chunk', samples: samples.buffer }, [samples.buffer]);
    this.buffer = new Float32Array(this.chunkSize);
    this.offset = 0;
  }
}

registerProcessor('eva-audio-capture', EvaAudioCaptureProcessor);
