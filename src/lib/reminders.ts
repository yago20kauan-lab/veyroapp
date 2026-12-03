import { db, type Routine } from '../db/schema'
import { mine } from '../db/repo'
import { localDate } from '../domain/plan'
import { buildReminders, remainingToday, type Reminder, type ReminderSettings } from '../domain/reminders'
import { cancelNotify, notifyAt } from './notify'
import { plannedMeals } from './diet'
import { getProfile } from './plan'

export async function reminderSettings(): Promise<ReminderSettings> {
  return ((await getProfile())?.settings.reminders as ReminderSettings | undefined) ?? {}
}

export async function currentReminders(settings?: ReminderSettings): Promise<Reminder[]> {
  const s = settings ?? (await reminderSettings())
  const { meals } = await plannedMeals(localDate())
  const routines = mine(await db.routines.toArray()) as Routine[]
  const workoutDays = [...new Set(routines.filter((r) => r.weekday != null && r.items.length).map((r) => r.weekday as number))]
  return buildReminders({ settings: s, meals: meals.map((m) => ({ name: m.name, time: m.time })), workoutDays })
}

let scheduled: string[] = []

/** Agenda os lembretes que faltam hoje (tocam com o app em segundo plano, onde o sistema permitir). */
export async function scheduleTodayReminders() {
  for (const t of scheduled) cancelNotify(t)
  scheduled = []
  try {
    for (const r of remainingToday(await currentReminders())) {
      const tag = `rem-${r.id}`
      notifyAt(r.at, r.title, r.body, tag, r.url)
      scheduled.push(tag)
    }
  } catch {
    /* sem perfil ainda */
  }
}
