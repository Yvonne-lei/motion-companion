import { useCallback, useEffect, useRef, useState } from 'react'

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'paused' | 'error'

type CameraError = {
  title: string
  message: string
}

function explainCameraError(error: unknown): CameraError {
  if (!(error instanceof DOMException)) {
    return { title: '摄像头启动失败', message: '出现了未知问题，请刷新页面后重试。' }
  }

  const explanations: Record<string, CameraError> = {
    NotAllowedError: {
      title: '没有摄像头权限',
      message: '请在浏览器地址栏旁打开摄像头权限，然后重新尝试。',
    },
    NotFoundError: {
      title: '没有找到摄像头',
      message: '请确认电脑已连接摄像头，并且系统能够识别该设备。',
    },
    NotReadableError: {
      title: '摄像头暂时不可用',
      message: '摄像头可能正被其他软件使用，请关闭视频会议软件后重试。',
    },
    OverconstrainedError: {
      title: '无法使用所选摄像头',
      message: '所选设备不支持当前设置，请尝试选择其他摄像头。',
    },
    SecurityError: {
      title: '浏览器阻止了摄像头',
      message: '请使用 HTTPS 网站或 localhost 本地地址访问。',
    },
  }

  return explanations[error.name] ?? {
    title: '摄像头启动失败',
    message: `浏览器返回了错误：${error.name}。请刷新页面后重试。`,
  }
}

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const autoReconnectAttemptedRef = useRef(false)
  const explicitlyStoppedRef = useRef(false)
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState<CameraError | null>(null)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDeviceId, setSelectedDeviceId] = useState('')

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const allDevices = await navigator.mediaDevices.enumerateDevices()
    const cameras = allDevices.filter((device) => device.kind === 'videoinput')
    setDevices(cameras)
    setSelectedDeviceId((current) => current || cameras[0]?.deviceId || '')
  }, [])

  const stopCamera = useCallback(() => {
    explicitlyStoppedRef.current = true
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setStatus('idle')
  }, [])

  const startCamera = useCallback(async (deviceId?: string) => {
    explicitlyStoppedRef.current = false
    // Internal page navigation can unmount the video, but need not close or
    // request the same camera again. Reuse a live stream for this component.
    const existing = streamRef.current
    if (existing?.getVideoTracks().some((track) => track.readyState === 'live')
      && (!deviceId || existing.getVideoTracks()[0]?.getSettings().deviceId === deviceId)) {
      try {
        existing.getVideoTracks().forEach(track => { track.enabled = true })
        if (videoRef.current) {
          videoRef.current.srcObject = existing
          await videoRef.current.play()
        }
        setError(null)
        setStatus('active')
      } catch (cameraError) {
        setError(explainCameraError(cameraError))
        setStatus('error')
      }
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError({
        title: '当前浏览器不支持摄像头',
        message: '请使用最新版 Chrome 或 Edge 打开本网站。',
      })
      setStatus('error')
      return
    }

    setStatus('requesting')
    setError(null)
    streamRef.current?.getTracks().forEach((track) => track.stop())

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        },
      })

      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      const activeDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId
      if (activeDeviceId) setSelectedDeviceId(activeDeviceId)
      setStatus('active')
      try { localStorage.setItem('motion-vision-camera-authorized', 'true') } catch { /* Browser storage may be disabled. */ }
      await refreshDevices()
    } catch (cameraError) {
      streamRef.current = null
      setError(explainCameraError(cameraError))
      setStatus('error')
    }
  }, [refreshDevices])

  const togglePause = useCallback(() => {
    const tracks = streamRef.current?.getVideoTracks()
    if (!tracks?.length) return
    const shouldEnable = status === 'paused'
    tracks.forEach((track) => {
      track.enabled = shouldEnable
    })
    setStatus(shouldEnable ? 'active' : 'paused')
  }, [status])

  const selectDevice = useCallback(async (deviceId: string) => {
    setSelectedDeviceId(deviceId)
    await startCamera(deviceId)
  }, [startCamera])

  // Restore the stream when an internal screen mounts a new video element.
  useEffect(() => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream || status !== 'active' || video.srcObject === stream) return
    video.srcObject = stream
    void video.play().catch((cameraError) => {
      setError(explainCameraError(cameraError))
      setStatus('error')
    })
  })

  // Auto-reconnect only after a previous successful start AND a browser grant.
  // A one-time or expired permission must still be granted by the user.
  useEffect(() => {
    if (!videoRef.current || status !== 'idle' || autoReconnectAttemptedRef.current || explicitlyStoppedRef.current) return
    autoReconnectAttemptedRef.current = true
    let previouslyAuthorized = false
    try { previouslyAuthorized = localStorage.getItem('motion-vision-camera-authorized') === 'true' } catch { /* Use the explicit start button. */ }
    if (!previouslyAuthorized || !navigator.permissions?.query) return
    void navigator.permissions.query({ name: 'camera' as PermissionName }).then((permission) => {
      if (permission.state === 'granted' && videoRef.current && !streamRef.current && !explicitlyStoppedRef.current) void startCamera()
    }).catch(() => { /* Unsupported permission queries use the explicit start button. */ })
  })

  useEffect(() => {
    return () => streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  return {
    videoRef,
    status,
    error,
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    togglePause,
    selectDevice,
  }
}
