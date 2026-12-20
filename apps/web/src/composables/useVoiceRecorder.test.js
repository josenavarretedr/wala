import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pickSupportedAudioMimeType,
  mapRecorderError,
  blobToPureBase64,
  useVoiceRecorder,
} from './useVoiceRecorder.js';

function createMockStream() {
  const stops = [];
  const track = {
    kind: 'audio',
    stop() {
      stops.push('stopped');
    },
  };
  return {
    stream: {
      getTracks: () => [track],
    },
    getStopCount: () => stops.length,
  };
}

function createMockMediaRecorderClass(supportedMimes = [], options = {}) {
  const instances = [];

  class MockMediaRecorder {
    static isTypeSupported(mime) {
      return supportedMimes.includes(mime);
    }

    constructor(stream, opts = {}) {
      this.stream = stream;
      this.mimeType = opts.mimeType || supportedMimes[0] || '';
      this.state = 'inactive';
      this.ondataavailable = null;
      this.onstop = null;
      this.onerror = null;
      this.startCalledWith = undefined;
      this.stopCalls = 0;
      instances.push(this);
    }

    start(timeslice) {
      this.state = 'recording';
      this.startCalledWith = timeslice;
      if (typeof options.onStart === 'function') {
        options.onStart(this);
      }
    }

    stop() {
      this.stopCalls += 1;
      if (this.state === 'inactive') return;
      this.state = 'inactive';

      if (typeof options.onBeforeStop === 'function') {
        options.onBeforeStop(this);
      } else if (options.emitChunk !== false && this.ondataavailable) {
        const size = options.chunkSize ?? 128;
        const payload = new Uint8Array(size);
        this.ondataavailable({ data: new Blob([payload], { type: this.mimeType || 'audio/webm' }) });
      }

      if (this.onstop) {
        queueMicrotask(() => this.onstop());
      }
    }
  }

  return { MockMediaRecorder, instances };
}

class MockFileReader {
  constructor() {
    this.result = null;
    this.error = null;
    this.onloadend = null;
    this.onerror = null;
  }

  readAsDataURL(blob) {
    queueMicrotask(() => {
      const mime = blob?.type || 'audio/webm';
      this.result = `data:${mime};base64,SGVsbG9XYWxh`;
      if (this.onloadend) this.onloadend();
    });
  }
}

function createFakeTimers() {
  let nextId = 1;
  const intervals = new Map();
  let clearedCount = 0;

  return {
    setIntervalFn(cb) {
      const id = nextId++;
      intervals.set(id, cb);
      return id;
    },
    clearIntervalFn(id) {
      if (intervals.delete(id)) {
        clearedCount += 1;
      }
    },
    tick() {
      for (const cb of [...intervals.values()]) {
        cb();
      }
    },
    getActiveCount: () => intervals.size,
    getClearedCount: () => clearedCount,
  };
}

function createMockAudioContext({ throwOnCreate = false } = {}) {
  let closedCount = 0;
  let disconnectedCount = 0;

  class MockAudioContext {
    constructor() {
      if (throwOnCreate) {
        throw new Error('AudioContext blocked by policy');
      }
      this.state = 'running';
    }
    createMediaStreamSource() {
      return {
        connect() {},
        disconnect() {
          disconnectedCount += 1;
        },
      };
    }
    createAnalyser() {
      return {
        fftSize: 256,
        frequencyBinCount: 4,
        getByteTimeDomainData(buf) {
          buf[0] = 128;
          buf[1] = 200;
          buf[2] = 56;
          buf[3] = 128;
        },
      };
    }
    close() {
      this.state = 'closed';
      closedCount += 1;
      return Promise.resolve();
    }
  }

  return {
    MockAudioContext,
    getClosedCount: () => closedCount,
    getDisconnectedCount: () => disconnectedCount,
  };
}

test('pickSupportedAudioMimeType selects Chrome opus, webm fallback, Safari mp4, or empty string', () => {
  const chrome = createMockMediaRecorderClass(['audio/webm;codecs=opus', 'audio/webm']).MockMediaRecorder;
  assert.equal(pickSupportedAudioMimeType(chrome), 'audio/webm;codecs=opus');

  const webmFallback = createMockMediaRecorderClass(['audio/webm', 'audio/mp4']).MockMediaRecorder;
  assert.equal(pickSupportedAudioMimeType(webmFallback), 'audio/webm');

  const safari = createMockMediaRecorderClass(['audio/mp4']).MockMediaRecorder;
  assert.equal(pickSupportedAudioMimeType(safari), 'audio/mp4');

  const none = createMockMediaRecorderClass([]).MockMediaRecorder;
  assert.equal(pickSupportedAudioMimeType(none), '');

  assert.equal(pickSupportedAudioMimeType(undefined), '');
});

test('useVoiceRecorder Chrome recording returns pure base64, normalized mime, and stops tracks', async () => {
  let currentTime = 1000;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm;codecs=opus', 'audio/webm'], {
    chunkSize: 512,
  });
  const timers = createFakeTimers();
  const audioCtx = createMockAudioContext();

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: audioCtx.MockAudioContext,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
    rafFn: (cb) => {
      // Ejecutar una sola vez para comprobar cálculo de audioLevel sin bucle infinito
      if (audioCtx.getClosedCount() === 0 && recorder.audioLevel.value === 0) {
        queueMicrotask(() => cb());
      }
      return 1;
    },
    cancelRafFn: () => {},
  });

  const started = await recorder.start();
  assert.equal(started, true);
  assert.equal(recorder.isRecording.value, true);
  assert.equal(recorder.rawMimeType.value, 'audio/webm;codecs=opus');
  assert.equal(recorder.mimeType.value, 'audio/webm');

  currentTime = 4500;
  const result = await recorder.stop();

  assert.ok(result);
  assert.equal(result.audioBase64, 'SGVsbG9XYWxh');
  assert.equal(result.audioBase64.includes('data:'), false);
  assert.equal(result.rawMimeType, 'audio/webm;codecs=opus');
  assert.equal(result.mimeType, 'audio/webm');
  assert.equal(result.durationSec, 3.5);
  assert.equal(result.bytes, 512);
  assert.equal(result.autoStopped, false);
  assert.equal(recorder.status.value, 'ready');
  assert.equal(mockStream.getStopCount(), 1);
  assert.equal(audioCtx.getClosedCount(), 1);
  assert.equal(timers.getActiveCount(), 0);
});

test('useVoiceRecorder Safari recording normalizes audio/mp4 to audio/m4a', async () => {
  let currentTime = 0;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/mp4'], {
    chunkSize: 300,
  });
  const timers = createFakeTimers();

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: null,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
  });

  await recorder.start();
  assert.equal(recorder.rawMimeType.value, 'audio/mp4');
  assert.equal(recorder.mimeType.value, 'audio/m4a');

  currentTime = 2200;
  const result = await recorder.stop();
  assert.ok(result);
  assert.equal(result.rawMimeType, 'audio/mp4');
  assert.equal(result.mimeType, 'audio/m4a');
  assert.equal(mockStream.getStopCount(), 1);
});

test('useVoiceRecorder triggers isNearLimit at 50s and auto-stops strictly at 60s', async () => {
  let currentTime = 0;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm;codecs=opus']);
  const timers = createFakeTimers();
  let autoStopPayload = null;

  const autoStopPromise = new Promise((resolve) => {
    autoStopPayload = resolve;
  });

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: null,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
    onAutoStop: (res) => autoStopPayload(res),
  });

  await recorder.start();
  currentTime = 49000;
  timers.tick();
  assert.equal(recorder.isNearLimit.value, false);

  currentTime = 50500;
  timers.tick();
  assert.equal(recorder.isNearLimit.value, true);

  currentTime = 60200;
  timers.tick();

  const res = await autoStopPromise;
  assert.equal(res.autoStopped, true);
  assert.equal(res.durationSec, 60);
  assert.equal(recorder.isRecording.value, false);
  assert.equal(mockStream.getStopCount(), 1);
  assert.equal(timers.getActiveCount(), 0);
});

test('useVoiceRecorder rejects recordings shorter than 0.5s and still stops tracks', async () => {
  let currentTime = 1000;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm']);
  const timers = createFakeTimers();

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: null,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
  });

  await recorder.start();
  currentTime = 1300; // 0.3s
  const result = await recorder.stop();

  assert.equal(result, null);
  assert.equal(recorder.status.value, 'error');
  assert.equal(recorder.error.value?.code, 'RECORDING_TOO_SHORT');
  assert.equal(recorder.error.value?.fallbackToTextRecommended, false);
  assert.equal(mockStream.getStopCount(), 1);
});

test('useVoiceRecorder rejects audio larger than 2 MB and recommends text fallback', async () => {
  let currentTime = 0;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm'], {
    chunkSize: 2 * 1024 * 1024 + 10,
  });
  const timers = createFakeTimers();

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: null,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
  });

  await recorder.start();
  currentTime = 3000;
  const result = await recorder.stop();

  assert.equal(result, null);
  assert.equal(recorder.status.value, 'error');
  assert.equal(recorder.error.value?.code, 'AUDIO_TOO_LARGE');
  assert.equal(recorder.error.value?.fallbackToTextRecommended, true);
  assert.equal(mockStream.getStopCount(), 1);
});

test('mapRecorderError and start() handle NotAllowedError, NotFoundError, NotReadableError, and missing MediaRecorder', async () => {
  for (const name of ['NotAllowedError', 'NotFoundError', 'NotReadableError']) {
    const mapped = mapRecorderError({ name });
    assert.equal(mapped.code, name);
    assert.equal(mapped.fallbackToTextRecommended, true);
    assert.ok(mapped.userMessage.length > 10);
  }

  const deniedRecorder = useVoiceRecorder({
    mediaDevices: {
      getUserMedia: async () => {
        const err = new Error('denied');
        err.name = 'NotAllowedError';
        throw err;
      },
    },
    MediaRecorderCtor: createMockMediaRecorderClass(['audio/webm']).MockMediaRecorder,
  });
  assert.equal(await deniedRecorder.start(), false);
  assert.equal(deniedRecorder.status.value, 'error');
  assert.equal(deniedRecorder.error.value?.code, 'NotAllowedError');
  assert.equal(deniedRecorder.error.value?.fallbackToTextRecommended, true);

  const unsupportedRecorder = useVoiceRecorder({
    mediaDevices: null,
    MediaRecorderCtor: undefined,
  });
  assert.equal(unsupportedRecorder.isSupported.value, false);
  assert.equal(await unsupportedRecorder.start(), false);
  assert.equal(unsupportedRecorder.error.value?.code, 'MEDIA_RECORDER_UNSUPPORTED');
  assert.equal(unsupportedRecorder.error.value?.fallbackToTextRecommended, true);
});

test('useVoiceRecorder cancel() stops tracks, closes AudioContext, clears timers, and resets to idle', async () => {
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm;codecs=opus']);
  const timers = createFakeTimers();
  const audioCtx = createMockAudioContext();

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: audioCtx.MockAudioContext,
    FileReaderCtor: MockFileReader,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
    rafFn: () => 42,
    cancelRafFn: () => {},
  });

  await recorder.start();
  assert.equal(recorder.status.value, 'recording');
  assert.equal(timers.getActiveCount(), 1);

  recorder.cancel();

  assert.equal(recorder.status.value, 'idle');
  assert.equal(recorder.lastResult.value, null);
  assert.equal(recorder.elapsedMs.value, 0);
  assert.equal(mockStream.getStopCount(), 1);
  assert.equal(audioCtx.getClosedCount(), 1);
  assert.equal(timers.getActiveCount(), 0);
});

test('useVoiceRecorder degrades safely when AudioContext throws', async () => {
  let currentTime = 0;
  const mockStream = createMockStream();
  const { MockMediaRecorder } = createMockMediaRecorderClass(['audio/webm;codecs=opus']);
  const timers = createFakeTimers();
  const failingAudioCtx = createMockAudioContext({ throwOnCreate: true });

  const recorder = useVoiceRecorder({
    mediaDevices: { getUserMedia: async () => mockStream.stream },
    MediaRecorderCtor: MockMediaRecorder,
    AudioContextCtor: failingAudioCtx.MockAudioContext,
    FileReaderCtor: MockFileReader,
    now: () => currentTime,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
  });

  const started = await recorder.start();
  assert.equal(started, true);
  assert.equal(recorder.audioLevel.value, 0);

  currentTime = 1500;
  const result = await recorder.stop();
  assert.ok(result);
  assert.equal(result.audioBase64, 'SGVsbG9XYWxh');
});

test('blobToPureBase64 strips data URL prefix cleanly', async () => {
  const b64 = await blobToPureBase64(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' }), MockFileReader);
  assert.equal(b64, 'SGVsbG9XYWxh');
  assert.equal(b64.startsWith('data:'), false);
});
