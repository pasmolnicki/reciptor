import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export default async function proxy(request: NextRequest) {
  const djangoUrl = new URL(
    process.env.DJANGO_BACKEND_URL ?? 'http://127.0.0.1:8000',
  )
  const backendUrl = new URL(
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
    djangoUrl,
  )
  const headers = new Headers(request.headers)

  // The browser's host belongs to Next, not Django. Let fetch set the
  // content length for the buffered multipart body.
  headers.delete('host')
  headers.delete('content-length')

  const body =
    request.method === 'GET' || request.method === 'HEAD'
      ? undefined
      : await request.arrayBuffer()
  const response = await fetch(backendUrl, {
    method: request.method,
    headers,
    body,
    redirect: 'manual',
  })

  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
}

export const config = {
  matcher: '/api/:path*',
}