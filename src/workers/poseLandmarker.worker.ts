import {
  PoseLandmarker,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'

type WorkerRequest =
  | { type: 'INITIALIZE' }
  | { type: 'DETECT'; bitmap: ImageBitmap; timestamp: number }
  | { type: 'CLOSE' }

type Delegate = 'GPU' | 'CPU'

let poseLandmarker: PoseLandmarker | null = null
let delegate: Delegate = 'CPU'

async function loadSampleImage() {
  const response = await fetch('/samples/pose_model.png')
  if (!response.ok) throw new Error('Self-test image could not be loaded.')
  return createImageBitmap(await response.blob())
}

async function createAndTest(delegateName: Delegate) {
  const vision = { wasmLoaderPath, wasmBinaryPath }
  const landmarker = await PoseLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: '/models/pose_landmarker_lite.task',
      delegate: delegateName,
    },
    runningMode: 'IMAGE',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  })

  const sample = await loadSampleImage()
  try {
    const result = landmarker.detect(sample)
    if (result.landmarks[0]?.length !== 33) {
      throw new Error('Self-test did not return 33 pose landmarks.')
    }
  } finally {
    sample.close()
  }

  await landmarker.setOptions({ runningMode: 'VIDEO' })
  return landmarker
}

async function initialize() {
  try {
    try {
      delegate = 'GPU'
      poseLandmarker = await createAndTest(delegate)
    } catch (gpuError) {
      console.warn('GPU pose initialization failed; using CPU.', gpuError)
      poseLandmarker?.close()
      delegate = 'CPU'
      poseLandmarker = await createAndTest(delegate)
    }

    self.postMessage({ type: 'READY', delegate, selfTestLandmarks: 33 })
  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      message: error instanceof Error ? error.message : 'Pose model initialization failed.',
    })
  }
}

function detect(bitmap: ImageBitmap, timestamp: number) {
  if (!poseLandmarker) {
    bitmap.close()
    self.postMessage({ type: 'ERROR', message: 'Pose model is not initialized.' })
    return
  }

  const startedAt = performance.now()
  try {
    const result = poseLandmarker.detectForVideo(bitmap, timestamp)
    const landmarks: NormalizedLandmark[] = result.landmarks[0] ?? []
    self.postMessage({
      type: 'RESULT',
      landmarks,
      inferenceMs: performance.now() - startedAt,
    })
  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      message: error instanceof Error ? error.message : 'Pose detection failed.',
    })
  } finally {
    bitmap.close()
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  if (message.type === 'INITIALIZE') void initialize()
  if (message.type === 'DETECT') detect(message.bitmap, message.timestamp)
  if (message.type === 'CLOSE') {
    poseLandmarker?.close()
    poseLandmarker = null
    self.close()
  }
}
