import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const APP = 'Coach Clawde'

export function useDocumentTitle(title: string | undefined) {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = title ? `${title} · ${APP}` : APP
  }, [title, pathname])
}

export function resetDocumentTitle() {
  document.title = APP
}
