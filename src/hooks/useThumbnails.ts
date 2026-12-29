import { useEffect, useState } from 'react'
import type { Project } from '../lib/db'
import { ASSETS_BUCKET, getSignedUrl } from '../lib/supabase'

/**
 * Resolves private storage paths (projects.thumbnail_url) into short-lived
 * signed URLs for display. Returns a map of projectId → signed URL.
 */
export function useThumbnails(projects: Project[]) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({})

  useEffect(() => {
    let live = true
    const targets = projects.filter((p) => p.thumbnail_url)
    if (!targets.length) {
      setThumbs({})
      return
    }
    void (async () => {
      const entries = await Promise.all(
        targets.map(async (p) => {
          const url = await getSignedUrl(ASSETS_BUCKET, p.thumbnail_url!)
          return [p.id, url] as const
        }),
      )
      if (live) {
        setThumbs(
          Object.fromEntries(entries.filter((e): e is [string, string] => e[1] !== null)),
        )
      }
    })()
    return () => {
      live = false
    }
  }, [projects])

  return thumbs
}
