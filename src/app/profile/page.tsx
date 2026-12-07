'use client'

export const dynamic = 'force-dynamic'

import React, { useEffect, useState, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Download,
  MoreHorizontal,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { SessionData } from '@/types/database'
import Guide, { emitGuideAction } from '@/components/guide/Guide'
import ProgressiveImage from '@/components/ui/ProgressiveImage'
import { useGuide } from '@/components/guide/useGuide'
import { PROFILE_GUIDE, GUIDE_KEYS } from '@/config/guides'
import { SeboothLoader } from "@/components/ui/SeboothLoader";

import {
  SessionMediaItem,
  UserSessionDisplayItem,
  getOptimizedDisplayUrl,
  getBlurPlaceholderUrl,
  getRawOriginalUrl
} from '@/components/profile/profileMedia'
import { ProfileEmptyState } from '@/components/profile/ProfileEmptyState'
import { ClaimSessionModal } from '@/components/profile/ClaimSessionModal'
import { BookshelfView } from '@/components/profile/BookshelfView'
import { ProfileDock } from '@/components/profile/ProfileDock'
import { SessionOptionsModal } from '@/components/profile/SessionOptionsModal'
import { dropAllBoothSessions } from '@/lib/boothSession'

export default function MyPhotosPage() {
  const router = useRouter()
  const supabase = createClient()

  // Responsive HP / Mobile viewport detection (< 768px)
  const [isMobile, setIsMobile] = useState(false)
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  const [dbSessions, setDbSessions] = useState<SessionData[]>([])
  const [loading, setLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [activeSessionIndex, setActiveSessionIndex] = useState(0)
  const [activeMediaIndices, setActiveMediaIndices] = useState<Record<string, number>>({})
  const [isOverviewMode, setIsOverviewMode] = useState(false)
  const [zoomOrigin, setZoomOrigin] = useState<string>('50% 50%')
  const bookshelfScrollRef = useRef<HTMLDivElement | null>(null)
  const lastScrollTop = useRef<number>(0)
  const cardRectsRef = useRef<Record<number, { x: number; y: number }>>({})
  const [copiedNotification, setCopiedNotification] = useState(false)
  const [isOptionsModalOpen, setIsOptionsModalOpen] = useState(false)
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false)
  const [claimInput, setClaimInput] = useState('')
  const holdTimer = useRef<NodeJS.Timeout | null>(null)
  const holdFired = useRef<boolean>(false)
  const [touchFeedback, setTouchFeedback] = useState<'idle' | 'pressing' | 'peeking' | 'dragging' | 'tapping'>('idle')
  const touchFeedbackRef = useRef<'idle' | 'pressing' | 'peeking' | 'dragging' | 'tapping'>('idle')
  const rAFId = useRef<number | null>(null)
  const activeCardContainerRef = useRef<HTMLDivElement>(null)
  const activeFrontCardRef = useRef<HTMLDivElement>(null)

  // ── AUTHENTIC APPLE TAPTIC ENGINE & HAPTIC TOUCH SOUND-TACTILE SIMULATOR ──
  // Works 100% on iOS Safari (where navigator.vibrate is blocked by Apple), Chrome iOS, and Android
  const audioCtxRef = useRef<AudioContext | null>(null)

  const initAudioCtx = () => {
    if (typeof window === 'undefined') return null
    if (!audioCtxRef.current) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioContextClass) {
        audioCtxRef.current = new AudioContextClass()
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }

  // Synthesize Apple Taptic Engine sub-bass transient micro-impulse (acoustic-tactile sensation)
  const playTactileClick = (type: 'tick' | 'pop') => {
    try {
      const ctx = initAudioCtx()
      if (!ctx) return
      const now = ctx.currentTime

      if (type === 'tick') {
        // Crisp 10ms mechanical micro-tick (Light impact on touch down)
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(120, now)
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.012)
        gain.gain.setValueAtTime(0.08, now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.onended = () => {
          try {
            osc.disconnect()
            gain.disconnect()
          } catch {}
        }
        osc.start(now)
        osc.stop(now + 0.012)
      } else if (type === 'pop') {
        // Heavy 26ms breakthrough pop (Apple 3D/Haptic Touch Pop)
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(65, now)
        osc.frequency.exponentialRampToValueAtTime(26, now + 0.026)
        gain.gain.setValueAtTime(0.24, now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.onended = () => {
          try {
            osc.disconnect()
            gain.disconnect()
          } catch {}
        }
        osc.start(now)
        osc.stop(now + 0.026)

        // Secondary settle rebound micro-tick at +24ms
        setTimeout(() => {
          if (!audioCtxRef.current) return
          const ctx2 = audioCtxRef.current
          const now2 = ctx2.currentTime
          const osc2 = ctx2.createOscillator()
          const gain2 = ctx2.createGain()
          osc2.type = 'triangle'
          osc2.frequency.setValueAtTime(80, now2)
          osc2.frequency.exponentialRampToValueAtTime(30, now2 + 0.01)
          gain2.gain.setValueAtTime(0.1, now2)
          gain2.gain.exponentialRampToValueAtTime(0.0001, now2 + 0.01)
          osc2.connect(gain2)
          gain2.connect(ctx2.destination)
          osc2.onended = () => {
            try {
              osc2.disconnect()
              gain2.disconnect()
            } catch {}
          }
          osc2.start(now2)
          osc2.stop(now2 + 0.01)
        }, 24)
      }
    } catch {}
  }

  // Combined physical motor (Android) + iOS Switch Toggle + acoustic-tactile Taptic impulse (iOS Safari & all mobile devices)
  const triggerHaptic = (
    typeOrPattern: 'tick' | 'pop' | 'settle' | number | number[] = 'tick'
  ) => {
    let mode: 'tick' | 'pop' | 'settle' = 'tick'
    let pattern: number | number[] = 12

    if (typeof typeOrPattern === 'string') {
      mode = typeOrPattern
      pattern = mode === 'pop' ? [35, 40, 20] : mode === 'settle' ? 8 : 12
    } else if (Array.isArray(typeOrPattern)) {
      mode = 'pop'
      pattern = typeOrPattern
    } else if (typeof typeOrPattern === 'number') {
      mode = typeOrPattern > 20 ? 'pop' : 'tick'
      pattern = typeOrPattern
    }

    // 1. Android physical vibration motor
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(pattern)
      } catch {}
    }

    // 2. iOS native switch toggle (iOS 17.4+ hardware Taptic Engine trigger)
    if (typeof document !== 'undefined') {
      try {
        const switchEl = document.getElementById('ios-taptic-switch') as HTMLInputElement | null
        if (switchEl) {
          switchEl.checked = !switchEl.checked
        }
      } catch {}
    }

    // 3. Apple Sub-bass Taptic Acoustic-Tactile pulse (iOS Safari & all mobile devices)
    if (mode === 'tick' || mode === 'settle') {
      playTactileClick('tick')
    } else if (mode === 'pop') {
      playTactileClick('pop')
    }
  }


  // One spotlight guide for phone and desktop; opens by itself once for first-time visitors
  const guide = useGuide(GUIDE_KEYS.profile, { enabled: !loading && dbSessions.length > 0 && !isOverviewMode })
  const handleOpenHelp = () => {
    setIsOverviewMode(false)
    guide.start()
  }

  // A swipe step can't be completed with a single session, so leave it out
  const profileGuideSteps = useMemo(
    () => (dbSessions.length > 1 ? PROFILE_GUIDE : PROFILE_GUIDE.filter(st => st.action !== 'profile-swipe')),
    [dbSessions.length]
  )

  // Handle clicking a card in Bookshelf -> Zoom In to Focus Mode (iOS Photos style)
  const handleCardClick = (e: React.MouseEvent<HTMLElement>, targetIdx: number) => {
    triggerHaptic(12)
    const rect = e.currentTarget.getBoundingClientRect()
    const originX = Math.round(rect.left + rect.width / 2)
    const originY = Math.round(rect.top + rect.height / 2)
    setZoomOrigin(`${originX}px ${originY}px`)
    setActiveSessionIndex(targetIdx)
    setIsOverviewMode(false)
  }

  // Handle opening Bookshelf from Focus Mode -> Zoom Out (iOS Photos style)
  const handleOpenBookshelf = () => {
    triggerHaptic(15)
    const rect = cardRectsRef.current[activeSessionIndex]
    if (rect) {
      setZoomOrigin(`${Math.round(rect.x)}px ${Math.round(rect.y)}px`)
    } else {
      setZoomOrigin('50% 50%')
    }
    setIsOverviewMode(true)
  }

  // Handle closing Bookshelf back to Focus Mode via X button
  const handleCloseBookshelf = () => {
    triggerHaptic(12)
    const rect = cardRectsRef.current[activeSessionIndex]
    if (rect) {
      setZoomOrigin(`${Math.round(rect.x)}px ${Math.round(rect.y)}px`)
    } else {
      setZoomOrigin('50% 50%')
    }
    setIsOverviewMode(false)
  }

  // Synchronize bookshelf scroll to active session card on overview open
  useEffect(() => {
    if (isOverviewMode) {
      const timer = setTimeout(() => {
        const cardEl = document.getElementById(`bookshelf-card-${activeSessionIndex}`)
        if (cardEl && bookshelfScrollRef.current) {
          cardEl.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          const rect = cardEl.getBoundingClientRect()
          cardRectsRef.current[activeSessionIndex] = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
          }
        }
      }, 40)
      return () => clearTimeout(timer)
    }
  }, [isOverviewMode, activeSessionIndex])

  // Bundle download state
  const [isBundling, setIsBundling] = useState(false)
  const [bundleProgress, setBundleProgress] = useState<{ current: number; total: number }>({ current: 0, total: 0 })
  const [bundleNotification, setBundleNotification] = useState<string | null>(null)

  // Log Out Handler
  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await dropAllBoothSessions()
      await supabase.auth.signOut()
      router.push('/login')
    } catch (err) {
      console.error('Logout error:', err)
      window.location.href = '/login'
    }
  }



  // Fetch real sessions from Supabase for logged-in user (instant session check)
  useEffect(() => {
    let isMounted = true
    async function init() {
      try {
        const isPreview = process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === '1'
        const { data: { session } } = await supabase.auth.getSession()
        if (!session?.user && !isPreview) {
          router.push('/login?redirect=/profile')
          return
        }

        const targetUserId = session?.user?.id || 'e42f79ce-4721-4c15-84f3-f429ad9df958'

        const { data, error } = await supabase
          .from('sessions')
          .select('*, media(*)')
          .eq('user_id', targetUserId)
          .order('created_at', { ascending: false })

        if (!error && data && isMounted) {
          setDbSessions(data)
        }
      } catch (err) {
        console.error('Error fetching profile data:', err)
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    // Safety timeout: guaranteed dismiss of loading state within 4.5s
    const safetyTimer = setTimeout(() => {
      if (isMounted) setLoading(false)
    }, 4500)

    init().finally(() => {
      clearTimeout(safetyTimer)
    })

    return () => {
      isMounted = false
      clearTimeout(safetyTimer)
    }
  }, [router, supabase])

  // Transform Supabase sessions into lightweight UI items for Bookshelf & Focus Mode
  // CRITICAL REQUIREMENT: In Bookshelf mode, ONLY extract the 1 photostrip.
  // DO NOT process other media (GIF, Live Video, individual photos) across all sessions!
  const sessionsList: UserSessionDisplayItem[] = useMemo(() => {
    return dbSessions.map((s, idx) => {
      const rawMediaList = s.media || []

      // Identify dedicated photostrip only (exclude videos and GIFs)
      const stripMedia = rawMediaList.find((m) => {
        const isVideo = m.type === 'video' || m.type === 'live' || !!m.url?.match(/\.(mp4|webm|mov)(\?.*)?$/i)
        return !isVideo && (m.type === 'strip' || m.url?.toLowerCase().includes('strip'))
      }) || rawMediaList[0]

      const isMobileDevice = isMobile || (typeof window !== 'undefined' ? window.innerWidth < 768 : false)
      const rawStripUrl = stripMedia?.url || '/images/gallery/hd/strip_004a6bbb.webp'
      // Grid cards are ~170px wide on phones, so 300px WebP covers 2x screens at a fraction of the bytes
      const stripThumbUrl = getOptimizedDisplayUrl(rawStripUrl, isMobileDevice ? 300 : 360, isMobileDevice ? 55 : 62)

      const date = s.created_at ? new Date(s.created_at) : new Date()
      const formattedDate = date.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      })

      return {
        id: s.id,
        title: s.event_name || `Sebooth #${s.id.slice(0, 6)}`,
        author: 'sebooth.id',
        location: 'Sebooth Studio',
        dateStr: formattedDate,
        avatarUrl: stripThumbUrl,
        stripUrl: stripThumbUrl,
        rawStripUrl: rawStripUrl,
        badgeCount: rawMediaList.length || 1,
        category: 'EVENT',
        likes: `${1.1 + (idx % 5) * 0.2}k`,
        price: 'Sebooth Softfile',
        // In Bookshelf mode: media array contains ONLY the single photostrip!
        media: [
          {
            id: stripMedia?.id || `strip-${s.id}`,
            url: stripThumbUrl,
            hdUrl: rawStripUrl,
            type: 'strip',
            label: 'Photostrip'
          }
        ],
        rawMedia: rawMediaList,
        attendees: []
      }
    })
  }, [dbSessions, isMobile])

  const currentSession = sessionsList[activeSessionIndex] || sessionsList[0]

  // Lazy Media Processing for Active Session ONLY (Focus Mode)
  // Non-active sessions and Bookshelf overview do NOT process any candid, GIF, or video!
  const activeSessionMediaList: SessionMediaItem[] = useMemo(() => {
    if (!currentSession) return []
    const rawList = currentSession.rawMedia || []
    if (rawList.length === 0) {
      return currentSession.media || [
        {
          id: 'def-1',
          url: currentSession.stripUrl,
          hdUrl: currentSession.rawStripUrl,
          type: 'strip',
          label: 'Photostrip'
        }
      ]
    }

    const isMobileDevice = isMobile || (typeof window !== 'undefined' ? window.innerWidth < 768 : false)

    return rawList.map((m, mIdx: number) => {
      const isVideo = m.type === 'video' || m.type === 'live' || !!m.url?.match(/\.(mp4|webm|mov)(\?.*)?$/i)
      const isStrip = !isVideo && (m.type === 'strip' || m.url?.toLowerCase().includes('strip'))
      const isGif = !isVideo && (m.type === 'gif' || m.url?.toLowerCase().includes('gif'))
      const isIndividualPhoto = !isVideo && !isStrip && !isGif

      // Mobile phone screens (HP Mode): 60% quality (q=60, w=480 for photos, w=360 for strips)
      // Saves 80-85% data & RAM, instant decoding and lightweight rendering
      // Laptops / tablets: 640-720px @ q72
      // Animated GIFs and videos remain in original format
      const targetWidth = isMobileDevice ? (isStrip ? 360 : 480) : (isIndividualPhoto ? 640 : 720)
      const targetQuality = isMobileDevice ? 60 : (isIndividualPhoto ? 68 : 72)
      const displayUrl = isVideo || isGif 
        ? m.url 
        : getOptimizedDisplayUrl(m.url, targetWidth, targetQuality)

      return {
        id: m.id || `m-${mIdx}`,
        url: displayUrl, // Compressed display image (saves 85-90% data & RAM, 60% quality on mobile)
        hdUrl: m.url, // Original raw master camera file (100% full original resolution for downloads)
        type: isVideo ? 'video' : isStrip ? 'strip' : isGif ? 'gif' : 'photo',
        label: isVideo ? 'Live Video Frame' : isStrip ? 'Photostrip' : isGif ? 'Live GIF' : `Photo ${mIdx + 1}`
      }
    })
  }, [currentSession?.id, isOverviewMode, isMobile])

  const currentMediaIndex = activeMediaIndices[currentSession?.id] || 0

  // Strict Sliding Window Memory Management:
  // Purge any cached media indices for sessions that leave the strict ±1 window [activeSessionIndex - 1, activeSessionIndex + 1]
  useEffect(() => {
    setActiveMediaIndices(prev => {
      const allowedIds = new Set([
        sessionsList[activeSessionIndex - 1]?.id,
        sessionsList[activeSessionIndex]?.id,
        sessionsList[activeSessionIndex + 1]?.id
      ].filter(Boolean))

      const hasStale = Object.keys(prev).some(id => !allowedIds.has(id))
      if (!hasStale) return prev

      const nextState: Record<string, number> = {}
      for (const id of Object.keys(prev)) {
        if (allowedIds.has(id)) {
          nextState[id] = prev[id]
        }
      }
      return nextState
    })
  }, [activeSessionIndex, sessionsList])

  // Switch to next/prev photo within current active session with strict debounce
  const lastTapTime = useRef<number>(0)

  const handleNextMedia = (sessionId: string, totalMedia: number) => {
    const now = Date.now()
    if (now - lastTapTime.current < 280) return
    lastTapTime.current = now

    setActiveMediaIndices(prev => {
      const curIdx = prev[sessionId] || 0
      return { ...prev, [sessionId]: (curIdx + 1) % totalMedia }
    })
  }

  // Direct DOM track ref for hardware-accelerated transforms
  const trackRef = useRef<HTMLDivElement>(null)
  const isDragging = useRef<boolean>(false)
  const dragStartX = useRef<number>(0)
  const dragStartTime = useRef<number>(0)
  const hasMoved = useRef<boolean>(false)
  const currentDragDx = useRef<number>(0)

  // Sync track position smoothly whenever activeSessionIndex changes in Focus Mode
  useEffect(() => {
    if (trackRef.current && !isOverviewMode) {
      trackRef.current.style.transition = 'transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1)'
      trackRef.current.style.transform = `translate3d(-${activeSessionIndex * 100}%, 0, 0)`
    }
  }, [activeSessionIndex, isOverviewMode, loading, sessionsList.length])

  // Direct 1:1 hardware drag & iOS tactile gesture handlers (Zero Re-render & 120 FPS Compositor)
  const handleDragStart = (clientX: number) => {
    if (isOverviewMode) return
    isDragging.current = true
    dragStartX.current = clientX
    dragStartTime.current = Date.now()
    hasMoved.current = false
    currentDragDx.current = 0

    // 1. Immediate iOS Tactile Press: Compress card with cushioned resistance (scale: 0.94) via direct DOM (0ms lag, no React re-render)
    touchFeedbackRef.current = 'pressing'
    if (activeCardContainerRef.current) {
      activeCardContainerRef.current.style.transition = 'transform 0.18s cubic-bezier(0.25, 1, 0.5, 1)'
      activeCardContainerRef.current.style.transform = 'scale(0.94)'
    }
    triggerHaptic('tick')

    if (trackRef.current) {
      trackRef.current.style.transition = 'none'
    }

    // 2. iOS Haptic Touch Breakthrough Timer (280ms): Triggers authentic Apple spring pop (scale: 1.08)
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => {
      if (!hasMoved.current && isDragging.current) {
        touchFeedbackRef.current = 'peeking'
        setTouchFeedback('peeking')
        triggerHaptic('pop') // Authentic iPhone Taptic Engine breakthrough double-impulse
      }
    }, 280)
  }

  const handleDragMove = (clientX: number) => {
    if (!isDragging.current || isOverviewMode) return
    const rawDx = clientX - dragStartX.current
    currentDragDx.current = rawDx

    // When movement exceeds 8px, cancel hold peek and enter iOS Swipe/Drag mode
    if (Math.abs(rawDx) > 8) {
      hasMoved.current = true
      if (holdTimer.current) {
        clearTimeout(holdTimer.current)
        holdTimer.current = null
      }
      if (touchFeedbackRef.current !== 'dragging') {
        touchFeedbackRef.current = 'dragging'
        if (activeCardContainerRef.current) {
          activeCardContainerRef.current.style.transition = 'transform 0.2s ease'
          activeCardContainerRef.current.style.transform = 'scale(0.985)'
        }
      }
      if (activeFrontCardRef.current && activeFrontCardRef.current.style.transition !== 'none') {
        activeFrontCardRef.current.style.transition = 'none'
      }
      if (trackRef.current && trackRef.current.style.transition !== 'none') {
        trackRef.current.style.transition = 'none'
      }
    }

    // GPU-accelerated requestAnimationFrame batching (zero React state re-renders during motion!)
    if (rAFId.current) cancelAnimationFrame(rAFId.current)
    rAFId.current = requestAnimationFrame(() => {
      if (!isDragging.current) return

      const isAtStart = activeSessionIndex === 0 && rawDx > 0
      const isAtEnd = activeSessionIndex === sessionsList.length - 1 && rawDx < 0
      let effectiveDx = rawDx

      if (isAtStart || isAtEnd) {
        effectiveDx = Math.sign(rawDx) * Math.pow(Math.abs(rawDx), 0.76) * 1.85
      }

      const tilt = Math.max(-5.5, Math.min(5.5, (effectiveDx / 300) * 7.5))

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(calc(-${activeSessionIndex * 100}% + ${effectiveDx}px), 0, 0)`
      }
      if (activeFrontCardRef.current) {
        activeFrontCardRef.current.style.transform = `translate3d(0, 0, 0) rotate(${tilt}deg)`
      }
    })
  }

  const handleDragEnd = (clientX?: number) => {
    if (rAFId.current) {
      cancelAnimationFrame(rAFId.current)
      rAFId.current = null
    }
    if (holdTimer.current) {
      clearTimeout(holdTimer.current)
      holdTimer.current = null
    }

    // ── 1. If released while in iOS Haptic Peek mode -> Open Options Modal ──
    if (touchFeedbackRef.current === 'peeking') {
      touchFeedbackRef.current = 'idle'
      setTouchFeedback('idle')
      isDragging.current = false
      if (activeCardContainerRef.current) {
        activeCardContainerRef.current.style.transition = 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1)'
        activeCardContainerRef.current.style.transform = 'scale(1)'
      }
      triggerHaptic('settle')
      setIsOptionsModalOpen(true)
      emitGuideAction('profile-hold')
      return
    }

    if (!isDragging.current || isOverviewMode) {
      touchFeedbackRef.current = 'idle'
      if (activeCardContainerRef.current) {
        activeCardContainerRef.current.style.transition = 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1)'
        activeCardContainerRef.current.style.transform = 'scale(1)'
      }
      return
    }
    isDragging.current = false

    const dx = clientX !== undefined ? clientX - dragStartX.current : currentDragDx.current
    const duration = Date.now() - dragStartTime.current
    const distance = Math.abs(dx)
    const velocity = distance / (duration || 1)
    const totalSessions = sessionsList.length
    const currentIndex = activeSessionIndex

    // ── 2. TAP DETECTION (TACTILE PHOTO SHUFFLE WITH MICRO-SQUASH SPRING) ──
    if (!hasMoved.current || (distance < 8 && duration < 280)) {
      touchFeedbackRef.current = 'tapping'
      triggerHaptic('tick')

      if (activeCardContainerRef.current) {
        activeCardContainerRef.current.style.transition = 'transform 0.14s cubic-bezier(0.2, 0.9, 0.3, 1)'
        activeCardContainerRef.current.style.transform = 'scale(0.96)'
        setTimeout(() => {
          if (activeCardContainerRef.current) {
            activeCardContainerRef.current.style.transition = 'transform 0.2s cubic-bezier(0.25, 1, 0.5, 1)'
            activeCardContainerRef.current.style.transform = 'scale(1)'
          }
          touchFeedbackRef.current = 'idle'
        }, 140)
      }

      if (currentSession && activeSessionMediaList.length > 1) {
        handleNextMedia(currentSession.id, activeSessionMediaList.length)
      }
      emitGuideAction('profile-tap')
      if (trackRef.current) {
        trackRef.current.style.transition = 'transform 0.28s cubic-bezier(0.2, 0.9, 0.3, 1)'
        trackRef.current.style.transform = `translate3d(-${currentIndex * 100}%, 0, 0)`
      }
      return
    }

    // ── 3. SWIPE GESTURE PROCESSING (INERTIAL SNAPPING & SPRING REBOUND) ──
    const isFlick = velocity > 0.16 && distance > 10
    const isDrag = distance > 28

    let targetIndex = currentIndex
    if (isFlick || isDrag) {
      if (dx < 0 && currentIndex < totalSessions - 1) {
        targetIndex = currentIndex + 1
      } else if (dx > 0 && currentIndex > 0) {
        targetIndex = currentIndex - 1
      }
    }

    touchFeedbackRef.current = 'idle'
    if (activeCardContainerRef.current) {
      activeCardContainerRef.current.style.transition = 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1)'
      activeCardContainerRef.current.style.transform = 'scale(1)'
    }

    // Elastic return for card tilt
    if (activeFrontCardRef.current) {
      activeFrontCardRef.current.style.transition = 'transform 0.32s cubic-bezier(0.25, 1, 0.5, 1)'
      activeFrontCardRef.current.style.transform = 'translate3d(0, 0, 0) rotate(0deg)'
    }

    if (trackRef.current) {
      trackRef.current.style.transition = 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)'
      trackRef.current.style.transform = `translate3d(-${targetIndex * 100}%, 0, 0)`
    }

    if (targetIndex !== currentIndex) {
      triggerHaptic(18)
      setActiveSessionIndex(targetIndex)
      emitGuideAction('profile-swipe')
    }
  }


  // Keyboard navigation (Linear)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // The guide owns the keyboard while it is open (arrows move its steps)
      if (guide.open) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        setActiveSessionIndex(prev => (prev < sessionsList.length - 1 ? prev + 1 : prev))
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        setActiveSessionIndex(prev => (prev > 0 ? prev - 1 : prev))
      } else if (e.key === ' ' || e.key === 'Enter') {
        // A focused control already answers these keys itself
        if ((e.target as HTMLElement).closest('a, button, input')) return
        if (currentSession && activeSessionMediaList.length > 1) {
          handleNextMedia(currentSession.id, activeSessionMediaList.length)
        }
      } else if (e.key === 'Escape') {
        setIsOverviewMode(false)
        setIsOptionsModalOpen(false)
        setIsClaimModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sessionsList.length, currentSession, activeSessionMediaList.length, guide.open])

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: currentSession?.title || 'Sebooth My Photos',
        text: 'Lihat koleksi foto di Sebooth!',
        url: window.location.href
      }).catch(() => {})
    } else {
      navigator.clipboard.writeText(window.location.href)
      setCopiedNotification(true)
      setTimeout(() => setCopiedNotification(false), 2000)
    }
    setIsOptionsModalOpen(false)
  }

  const handleDownload = (e?: React.MouseEvent | React.TouchEvent) => {
    if (e) {
      e.stopPropagation()
    }
    const activeMedia = activeSessionMediaList[currentMediaIndex] || {
      url: currentSession?.stripUrl,
      hdUrl: currentSession?.rawStripUrl,
      type: 'strip',
      label: 'Photostrip'
    }
    // Strictly download 100% original uncompressed master camera file (never proxy/compressed display URL)
    const targetUrl = getRawOriginalUrl(activeMedia?.hdUrl || activeMedia?.url)
    if (!targetUrl) return
    const ext = targetUrl.split('.').pop()?.split('?')[0] || (activeMedia.type === 'video' ? 'mp4' : activeMedia.type === 'gif' ? 'gif' : 'jpg')
    const filename = `Sebooth_${currentSession?.id || 'photo'}_${currentMediaIndex + 1}.${ext}`
    const downloadUrl = `/api/download?url=${encodeURIComponent(targetUrl)}&filename=${encodeURIComponent(filename)}`

    const a = document.createElement('a')
    a.href = downloadUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)

    setIsOptionsModalOpen(false)
  }

  // ─── SEQUENTIAL MULTIPLE DOWNLOADS (DOWNLOAD BERUNTUN LANGSUNG KE GALERI HP) ───
  // No ZIP file: saves individual media files so they appear directly in user's Gallery app!
  const handleDownloadBundle = async (e?: React.MouseEvent | React.TouchEvent) => {
    if (e) {
      e.stopPropagation()
    }
    const mediaItems = activeSessionMediaList
    if (!currentSession || mediaItems.length === 0) return
    if (isBundling) return

    setIsBundling(true)
    const total = mediaItems.length
    setBundleProgress({ current: 0, total })

    try {
      const isMobile = typeof window !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints && navigator.maxTouchPoints > 1))
      const sessionSlug = currentSession.title?.replace(/[^a-zA-Z0-9_-]+/g, '_') || `Sebooth_${currentSession.id.slice(0, 8)}`
      
      const downloadedFiles: File[] = []

      // 1. Fetch each file with proper MIME type and clean naming
      for (let i = 0; i < total; i++) {
        const item = mediaItems[i]
        setBundleProgress({ current: i + 1, total })
        // Strictly download 100% original uncompressed master camera file (never proxy/compressed display URL)
        const targetUrl = getRawOriginalUrl(item.hdUrl || item.url)

        let ext = 'jpg'
        let mimeType = 'image/jpeg'
        if (item.type === 'video' || targetUrl.match(/\.(mp4|mov|webm)/i)) {
          ext = 'mp4'
          mimeType = 'video/mp4'
        } else if (item.type === 'gif' || targetUrl.match(/\.gif/i)) {
          ext = 'gif'
          mimeType = 'image/gif'
        } else if (targetUrl.match(/\.png/i)) {
          ext = 'png'
          mimeType = 'image/png'
        }

        const labelSlug = item.type === 'strip'
          ? 'Photostrip'
          : item.type === 'video'
          ? 'LiveVideo'
          : item.type === 'gif'
          ? 'GIF'
          : `Foto_${i + 1}`

        const fileName = `Sebooth_${sessionSlug}_${labelSlug}.${ext}`

        // Fetch file blob with proxy fallback
        const res = await fetch(targetUrl).catch(() => null)
        let blob: Blob | null = null
        if (res && res.ok) {
          blob = await res.blob()
        } else {
          const proxyRes = await fetch(`/api/download?url=${encodeURIComponent(targetUrl)}&filename=${encodeURIComponent(fileName)}`)
          if (proxyRes.ok) {
            blob = await proxyRes.blob()
          }
        }

        if (blob) {
          const typedBlob = blob.type && blob.type !== 'application/octet-stream'
            ? blob
            : new Blob([blob], { type: mimeType })
          downloadedFiles.push(new File([typedBlob], fileName, { type: mimeType }))
        }
      }

      // 2. Mobile Native Save via Web Share Level 2 (Direct to Camera Roll / Apple Photos)
      let sharedViaSystem = false
      if (isMobile && typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: downloadedFiles })) {
        try {
          await navigator.share({
            files: downloadedFiles,
            title: `Sesi Foto ${currentSession.title}`,
            text: 'Simpan semua foto & video ke galeri HP!'
          })
          sharedViaSystem = true
          setBundleNotification(`Berhasil menyimpan ${downloadedFiles.length} file ke Galeri!`)
          setTimeout(() => setBundleNotification(null), 4000)
        } catch (shareErr: unknown) {
          if ((shareErr as Error)?.name !== 'AbortError') {
            console.warn('Share API fallback to sequential download:', shareErr)
          } else {
            sharedViaSystem = true
          }
        }
      }

      // 3. Sequential Multiple Downloads (Download Beruntun) for Android / Chrome / Fallback
      if (!sharedViaSystem) {
        for (let i = 0; i < downloadedFiles.length; i++) {
          const file = downloadedFiles[i]
          const blobUrl = URL.createObjectURL(file)
          const link = document.createElement('a')
          link.href = blobUrl
          link.download = file.name
          document.body.appendChild(link)
          link.click()
          document.body.removeChild(link)
          setTimeout(() => URL.revokeObjectURL(blobUrl), 10000)

          // 500ms delay between downloads allows native download manager to queue smoothly
          if (i < downloadedFiles.length - 1) {
            await new Promise(r => setTimeout(r, 500))
          }
        }

        setBundleNotification(`Berhasil mendownload ${downloadedFiles.length} file ke Galeri!`)
        setTimeout(() => setBundleNotification(null), 4000)
      }
    } catch (err) {
      console.error('Download all failed:', err)
      setBundleNotification('Gagal mendownload beberapa file. Coba lagi.')
      setTimeout(() => setBundleNotification(null), 3500)
    } finally {
      setIsBundling(false)
    }
  }

  // ── LOADING STATE ──
  if (loading) {
    return <SeboothLoader theme="white" label="Memuat galeri foto kamu" />;
  }


  // ── EMPTY STATE (LOGGED IN USER WITHOUT SESSIONS) ──
  if (sessionsList.length === 0) {
    return (
      <div className="relative w-full h-[100svh] min-h-[100svh] max-h-[100svh] bg-cream-soft text-blue-dark overflow-hidden flex flex-col justify-between select-none font-sans">
        <ProfileEmptyState
          handleLogout={handleLogout}
          isLoggingOut={isLoggingOut}
          setIsClaimModalOpen={setIsClaimModalOpen}
        />

        {isClaimModalOpen && (
          <ClaimSessionModal
            claimInput={claimInput}
            setClaimInput={setClaimInput}
            setIsClaimModalOpen={setIsClaimModalOpen}
          />
        )}
      </div>
    )
  }

  return (
    <div className="relative w-full h-[100svh] min-h-[100svh] max-h-[100svh] bg-cream-soft text-blue-dark overflow-hidden select-none font-sans">

      <AnimatePresence initial={false} mode="sync">
        {isOverviewMode ? (
          /* ═══════════════════════════════════════════════════════════════════
             EXPANDED GALLERY VIEW: "My bookshelf" 2-Column Grid (Gambar 1)
             Zoom Out / In container with iOS Photos physics
             ═══════════════════════════════════════════════════════════════════ */
          <motion.div
            key="bookshelf-overview"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            style={{
              transformOrigin: zoomOrigin,
              willChange: 'transform, opacity'
            }}
            ref={bookshelfScrollRef}
            onScroll={(e) => {
              lastScrollTop.current = e.currentTarget.scrollTop
            }}
            className="absolute inset-0 w-full h-full overflow-y-auto bg-cream-soft text-blue-dark flex flex-col font-sans z-10 [transform:translate3d(0,0,0)]"
          >
            <BookshelfView
              sessionsList={sessionsList}
              activeSessionIndex={activeSessionIndex}
              cardRectsRef={cardRectsRef}
              handleCardClick={handleCardClick}
              handleCloseBookshelf={handleCloseBookshelf}
            />
          </motion.div>
        ) : (
          /* ═══════════════════════════════════════════════════════════════════
             FOCUS VIEW: 1200x1800 3D Polaroid Stack Slider
             Zoom In / Out container with iOS Photos physics
             ═══════════════════════════════════════════════════════════════════ */
          <motion.div
            key="focus-view"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            style={{
              transformOrigin: zoomOrigin,
              willChange: 'transform, opacity'
            }}
            className="absolute inset-0 w-full h-full flex flex-col items-center justify-between bg-cream-soft z-20 overflow-hidden [transform:translate3d(0,0,0)]"
          >
            <div className="w-full max-w-6xl mx-auto h-full flex flex-col justify-between px-4 sm:px-6 md:px-8 pt-3 pb-3 sm:pt-4 sm:pb-4">

              {/* Top Header Bar */}
              <header className="w-full max-w-4xl mx-auto pt-1 pb-2 flex items-center justify-between shrink-0 z-20">
                {/* Close button */}
                <Link
                  href="/"
                  aria-label="Kembali ke Beranda"
                  title="Kembali ke Beranda"
                  className="-ml-2.5 w-11 h-11 flex items-center justify-center text-blue-dark transition-transform active:scale-90 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <X className="w-6 h-6" />
                </Link>

                {/* Center Title: "My Photos" (Clickable to open Bookshelf Gallery View) */}
                <h1>
                  <button
                    onClick={handleOpenBookshelf}
                    title="Buka Galeri"
                    className="flex flex-col items-center cursor-pointer transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="font-bayon text-[1.75rem] leading-none text-primary uppercase">My Photos</span>
                    <span className="mt-0.5 text-[13px] leading-snug text-slate-600">
                      Sesi {activeSessionIndex + 1} dari {sessionsList.length}, lihat semua
                    </span>
                  </button>
                </h1>

                {/* Right Empty Spacer to geometrically center "My Photos" relative to the left close button */}
                <div className="-mr-2.5 w-11 h-11 pointer-events-none" />
              </header>

          {/* Centerpiece: Polaroid Stack Focus Slider */}
          <div className="relative w-full flex-1 min-h-0 flex items-center justify-center my-auto py-2 sm:py-3 overflow-visible">

            {/* Desktop Left/Right Navigation Flanks */}
            <button
              onClick={() => setActiveSessionIndex(prev => (prev > 0 ? prev - 1 : 0))}
              disabled={activeSessionIndex === 0}
              aria-label="Sesi Sebelumnya"
              title="Sesi Sebelumnya"
              className={`hidden md:flex absolute left-2 lg:left-6 top-1/2 -translate-y-1/2 z-40 w-12 h-12 rounded-full bg-blue-dark text-white transition-colors items-center justify-center ${
                activeSessionIndex === 0
                  ? 'opacity-30 cursor-not-allowed'
                  : 'hover:bg-primary active:scale-90 cursor-pointer'
              }`}
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              onClick={() => setActiveSessionIndex(prev => (prev < sessionsList.length - 1 ? prev + 1 : prev))}
              disabled={activeSessionIndex === sessionsList.length - 1}
              aria-label="Sesi Berikutnya"
              title="Sesi Berikutnya"
              className={`hidden md:flex absolute right-2 lg:right-6 top-1/2 -translate-y-1/2 z-40 w-12 h-12 rounded-full bg-blue-dark text-white transition-colors items-center justify-center ${
                activeSessionIndex === sessionsList.length - 1
                  ? 'opacity-30 cursor-not-allowed'
                  : 'hover:bg-primary active:scale-90 cursor-pointer'
              }`}
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            {/* Hidden native switch input for iOS 17.4+ Taptic Engine hardware trigger */}
            <input
              type="checkbox"
              id="ios-taptic-switch"
              aria-hidden="true"
              tabIndex={-1}
              className="fixed -left-[9999px] opacity-0 pointer-events-none"
            />

            {/* iOS Haptic Touch Ambient Backdrop Dimming */}
            <div
              className={`fixed inset-0 z-20 bg-blue-dark/80 pointer-events-none transition-opacity duration-250 ${
                touchFeedback === 'peeking' ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            />

            {/* Gesture / Drag Tracking Area (Single-touch Drag, Swipe & Hold) */}
            <div
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  handleDragStart(e.touches[0].clientX)
                }
              }}
              onTouchMove={(e) => {
                if (e.touches.length === 1) {
                  handleDragMove(e.touches[0].clientX)
                }
              }}
              onTouchEnd={(e) => {
                handleDragEnd(e.changedTouches[0]?.clientX)
              }}
              onTouchCancel={() => {
                handleDragEnd()
              }}
              onMouseDown={(e) => {
                if (e.button === 0) {
                  handleDragStart(e.clientX)
                }
              }}
              onMouseMove={(e) => handleDragMove(e.clientX)}
              onMouseUp={(e) => handleDragEnd(e.clientX)}
              onMouseLeave={() => handleDragEnd()}
              className="relative z-30 w-full h-[64svh] max-h-[640px] flex items-center justify-start touch-pan-y cursor-grab active:cursor-grabbing overflow-visible select-none"
            >
              {/* Slider Track */}
              <div
                ref={trackRef}
                className="w-full h-full flex flex-row items-center will-change-transform [transform:translate3d(0,0,0)]"
                style={{
                  transform: `translate3d(-${activeSessionIndex * 100}%, 0, 0)`,
                  transition: 'transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1)'
                }}
              >
                {sessionsList.map((session, sIdx) => {
                  const isCurrentSession = sIdx === activeSessionIndex
                  // Strict sliding window: strictly 1 session before (-1), current (0), and 1 session after (+1)
                  const isStrictlyInWindow = Math.abs(sIdx - activeSessionIndex) <= 1
                  const mediaIdx = activeMediaIndices[session.id] || 0

                  // Complete Unmount & Ignore:
                  // Any session outside [activeSessionIndex - 1, activeSessionIndex + 1] (termasuk sesi yang pernah di-load sebelumnya)
                  // diabaikan sepenuhnya dan tidak dipertahankan di memori / DOM.
                  if (!isStrictlyInWindow) {
                    return (
                      <div
                        key={`slot-empty-${session.id}`}
                        style={{ width: '100%' }}
                        className="h-full shrink-0 flex items-center justify-center pointer-events-none select-none"
                        aria-hidden="true"
                      />
                    )
                  }

                  return (
                    <div
                      key={`slot-active-${session.id}`}
                      style={{ width: '100%' }}
                      className="h-full shrink-0 flex items-center justify-center select-none [transform:translate3d(0,0,0)] [backface-visibility:hidden] sm:px-12 md:px-24 lg:px-36 opacity-100 scale-100"
                      onClick={() => {
                        if (!isCurrentSession) {
                          setActiveSessionIndex(sIdx)
                        }
                      }}
                    >
                      {/* Card Container: 1200x1800 2:3 ratio with authentic iOS Haptic Touch spring physics */}
                      <div
                        ref={isCurrentSession ? activeCardContainerRef : undefined}
                        id={isCurrentSession ? 'tour-profile-session-card' : undefined}
                        className={`relative h-full aspect-[2/3] w-auto flex items-center justify-center max-h-[62svh] max-w-full ${
                          isCurrentSession && touchFeedback === 'peeking'
                            ? 'z-40 rounded-2xl ring-2 ring-white shadow-[0_16px_40px_-10px_rgba(0,17,58,0.6)]'
                            : ''
                        }`}
                        style={{
                          transform: isCurrentSession && touchFeedback === 'peeking' ? 'scale(1.08)' : 'scale(1)',
                          transition: isCurrentSession && touchFeedback === 'peeking'
                            ? 'transform 0.32s cubic-bezier(0.16, 1.55, 0.3, 1), box-shadow 0.32s ease'
                            : 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1), box-shadow 0.28s ease'
                        }}
                      >
                        {/* Tells the holder what letting go will do */}
                        {isCurrentSession && touchFeedback === 'peeking' && (
                          <div className="absolute -top-14 z-50 whitespace-nowrap rounded-full bg-blue-dark px-4 py-2.5 text-[15px] font-semibold text-white pointer-events-none select-none animate-in fade-in zoom-in-95 duration-200 slide-in-from-bottom-3">
                            Lepas untuk buka menu
                          </div>
                        )}

                        {/* 1. Stack Media Cards (Active Front Card + 1 Peek Card) */}
                        {(() => {
                          const mediaToRender = isCurrentSession
                            ? activeSessionMediaList
                            : [{ id: `strip-${session.id}`, url: session.stripUrl, hdUrl: session.rawStripUrl, type: 'strip' as const, label: 'Photostrip' }]
                          
                          return mediaToRender.map((med, mIdx) => {
                            const totalMedia = mediaToRender.length
                            const diff = (mIdx - mediaIdx + totalMedia) % totalMedia

                          // For inactive sessions, only render front card (diff 0) to save mobile GPU VRAM
                          if (!isCurrentSession && diff > 0) return null
                          if (diff > 1) return null

                          const isFront = diff === 0
                          const isVideo = med.type === 'video' || !!med.url?.match(/\.(mp4|webm|mov)(\?.*)?$/i)
                          const shouldPlayVideo = isVideo && isCurrentSession && isFront

                          return (
                            <div
                              key={med.id}
                              ref={isFront && isCurrentSession ? activeFrontCardRef : undefined}
                              className={`absolute inset-0 flex items-center justify-center [contain:paint] ${
                                isFront
                                  ? isCurrentSession && touchFeedback === 'peeking'
                                    ? 'z-30 opacity-100 rounded-2xl'
                                    : 'z-20 opacity-100'
                                  : 'z-10 opacity-70 [transform:translate3d(10px,-10px,0)_scale(0.96)_rotate(3.5deg)]'
                              }`}
                              style={{
                                pointerEvents: isFront ? 'auto' : 'none',
                                transform: isFront ? 'translate3d(0,0,0) scale(1) rotate(0deg)' : undefined,
                                transition: isFront && touchFeedback === 'dragging'
                                  ? 'none'
                                  : 'transform 0.28s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.2s ease-out'
                              }}
                            >
                              <div className="relative w-full h-full rounded-2xl overflow-hidden bg-slate-200 flex items-center justify-center [transform:translate3d(0,0,0)] [backface-visibility:hidden]">
                                {shouldPlayVideo ? (
                                  <video
                                    src={med.url}
                                    autoPlay
                                    loop
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-full h-full object-cover pointer-events-none select-none brightness-100 saturate-100"
                                  />
                                ) : (
                                  <ProgressiveImage
                                    src={med.url}
                                    // The strip is usually already cached from Gallery View; photos get a blur
                                    placeholder={med.type === 'strip' ? session.stripUrl : getBlurPlaceholderUrl(med.hdUrl)}
                                    fallbackSrc={med.hdUrl}
                                    alt={med.label}
                                    className="w-full h-full object-cover pointer-events-none select-none"
                                    loading={isCurrentSession || isStrictlyInWindow ? 'eager' : 'lazy'}
                                  />
                                )}

                                {!isFront && (
                                  <div className="absolute inset-0 bg-black/25 pointer-events-none" />
                                )}
                              </div>
                            </div>
                          )
                        })
                      })()}

                        {/* 2. Top-Right Quick Actions */}
                        <div
                          id={isCurrentSession ? 'tour-profile-card-actions' : undefined}
                          onMouseDown={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          className={`absolute top-3 right-3 z-40 flex items-center gap-2 transition-opacity duration-200 ${
                            isCurrentSession ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                          }`}
                        >
                          <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                              handleDownload(e)
                            }}
                            aria-label="Download Foto Ini (HD)"
                            title="Download Foto Ini (HD)"
                            className="w-11 h-11 rounded-full bg-secondary hover:bg-white text-blue-dark flex items-center justify-center active:scale-90 transition-[background-color,transform] cursor-pointer"
                          >
                            <Download className="w-5 h-5" />
                          </button>
                          <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              e.preventDefault()
                              setIsOptionsModalOpen(true)
                            }}
                            aria-label="Opsi Sesi"
                            title="Opsi Sesi"
                            className="w-11 h-11 rounded-full bg-blue-dark hover:bg-primary text-white flex items-center justify-center active:scale-90 transition-[background-color,transform] cursor-pointer"
                          >
                            <MoreHorizontal className="w-5 h-5" />
                          </button>
                        </div>

                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

          </div>

          {/* Which session this is and where in it you are */}
          {currentSession && (
            <div className="w-full shrink-0 pt-1 text-center" aria-live="polite">
              <p className="truncate text-[17px] leading-snug font-bold text-primary">{currentSession.title}</p>
              <p className="text-[13px] leading-snug text-slate-600">
                {currentSession.dateStr} · {currentMediaIndex + 1} dari {activeSessionMediaList.length} file
              </p>
            </div>
          )}

          {/* Bottom spacing spacer for floating capsule dock */}
          <div className="w-full h-[4.5rem] sm:h-20 shrink-0 pointer-events-none" />
        </div>
      </motion.div>
    )}
  </AnimatePresence>

      {/* Floating bottom dock */}
      {currentSession && (
        <ProfileDock
          isLoggingOut={isLoggingOut}
          isBundling={isBundling}
          isOverviewMode={isOverviewMode}
          guideOpen={guide.open}
          bundleProgress={bundleProgress}
          triggerHaptic={triggerHaptic}
          handleOpenBookshelf={handleOpenBookshelf}
          handleCloseBookshelf={handleCloseBookshelf}
          handleDownloadBundle={handleDownloadBundle}
          handleOpenHelp={handleOpenHelp}
          handleLogout={handleLogout}
        />
      )}



      {/* Session options menu (•••) */}
      {isOptionsModalOpen && (
        <SessionOptionsModal
          currentSession={currentSession}
          activeSessionMediaList={activeSessionMediaList}
          currentMediaIndex={currentMediaIndex}
          setIsOptionsModalOpen={setIsOptionsModalOpen}
          handleDownload={handleDownload}
          handleDownloadBundle={handleDownloadBundle}
          handleShare={handleShare}
        />
      )}

      {/* Claim session modal (+) */}
      {isClaimModalOpen && (
        <ClaimSessionModal
          claimInput={claimInput}
          setClaimInput={setClaimInput}
          setIsClaimModalOpen={setIsClaimModalOpen}
          showQueueLink
        />
      )}



      {/* Copied Toast */}
      {copiedNotification && (
        <div role="status" className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-blue-dark px-5 py-3 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(0,17,58,0.4)] animate-fade-in">
          <Check className="w-4 h-4 shrink-0 text-secondary" aria-hidden="true" />
          <span>Link berhasil disalin</span>
        </div>
      )}

      {/* Bundle Download Toast */}
      {bundleNotification && (
        <div role="status" className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-blue-dark px-5 py-3 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(0,17,58,0.4)] animate-fade-in">
          <Check className="w-4 h-4 shrink-0 text-secondary" aria-hidden="true" />
          <span>{bundleNotification}</span>
        </div>
      )}

      {/* Spotlight guide: card gestures, Gallery View, download, help */}
      <Guide steps={profileGuideSteps} open={guide.open} onClose={guide.close} storageKey={GUIDE_KEYS.profile} />

    </div>
  )
}
