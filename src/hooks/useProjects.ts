import { useCallback, useEffect, useState } from 'react'
import { listProjects, type Project } from '../lib/db'

export function useProjects(userId: string | undefined) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      setProjects(await listProjects(userId))
    } catch {
      setError('Could not load projects')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { projects, loading, error, refresh }
}
