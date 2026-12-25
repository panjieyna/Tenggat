export default {
  async scheduled(_controller, env) {
    if (!env.CRON_SECRET) throw new Error('CRON_SECRET belum dipasang.')
    const response = await fetch('https://tenggat-manage.vercel.app/api/reminder-cron', {
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      redirect: 'error',
      signal: AbortSignal.timeout(25_000),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`Endpoint pengingat Tenggat mengembalikan HTTP ${response.status}.`)
    }
    console.log('Pengingat Tenggat', await response.json())
  },
}
