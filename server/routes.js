import { createApi, MAX_BOARD_BYTES } from './api.js'
import { createAuth } from './auth.js'
import { createBoardStore } from './boards.js'
import { createReminderApi } from './reminders.js'

export function createServerRoutes(execute, { secureCookies = true, maxBoardBytes = MAX_BOARD_BYTES } = {}) {
  const boards = createBoardStore(execute)
  const auth = createAuth(execute, boards, { secureCookies, maxBoardBytes })
  const boardApi = createApi(boards, { secureCookies, maxBoardBytes, getAccount: auth.getAccount })
  const remindersApi = createReminderApi(execute, boards, { secureCookies, auth })

  function handle(request, pathname) {
    switch (pathname) {
      case '/api/auth':
      case '/api/auth-callback':
        return auth.handle(request, pathname)
      case '/api/reminders':
      case '/api/reminder-cron':
        return remindersApi(request, pathname)
      default:
        return boardApi(request, pathname)
    }
  }

  return { handle, boards }
}
