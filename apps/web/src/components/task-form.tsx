'use client';
import { TASK_PRIORITY_LABELS, type Task, type TaskPriority } from '@flowera/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '@flowera/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { ApiClientError, apiSend } from '@/lib/client-api';

interface Props {
  slug: string;
  projects: Array<{ id: string; name: string }>;
  people: Array<{ id: string; name: string }>;
  task?: Task;
  defaultProjectId?: string;
  defaultAssigneeId?: string;
}

const PRIORITIES = Object.entries(TASK_PRIORITY_LABELS) as Array<[TaskPriority, string]>;

/** Aufgabe erfassen und bearbeiten; der Status wird separat gewechselt. */
export function TaskForm({ slug, projects, people, task, defaultProjectId, defaultAssigneeId }: Props) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const body = {
      title: data.title,
      priority: data.priority,
      dueDate: data.dueDate ?? '',
      assigneeId: data.assigneeId ?? '',
      projectId: data.projectId ?? '',
      description: data.description,
    };
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      if (task) {
        await apiSend('PATCH', `/t/${slug}/tasks/${task.id}`, body);
        setMessage({ tone: 'success', text: 'Änderungen gespeichert.' });
        router.refresh();
      } else {
        const created = await apiSend<Task>('POST', `/t/${slug}/tasks`, body);
        router.push(`/t/${slug}/aufgaben/${created.id}`);
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrors(err.fields);
        setMessage({ tone: 'danger', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  // Bisheriges Projekt und bisherige Person bleiben wählbar, auch wenn sie nicht in den Optionen stehen.
  const projectOptions =
    task?.project && !projects.some((p) => p.id === task.project!.id)
      ? [{ id: task.project.id, name: `${task.project.number} · ${task.project.name}` }, ...projects]
      : projects;
  const peopleOptions =
    task?.assignee && !people.some((p) => p.id === task.assignee!.userId)
      ? [{ id: task.assignee.userId, name: task.assignee.displayName }, ...people]
      : people;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Titel" error={errors.title} required className="sm:col-span-2">
          {(p) => <Input {...p} name="title" defaultValue={task?.title} maxLength={200} autoComplete="off" />}
        </Field>
        <Field label="Zuständig" error={errors.assigneeId} hint="Optional">
          {(p) => (
            <Select {...p} name="assigneeId" defaultValue={task ? (task.assignee?.userId ?? '') : (defaultAssigneeId ?? '')}>
              <option value="">Niemand zugewiesen</option>
              {peopleOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Fällig am" error={errors.dueDate} hint="Optional">
          {(p) => <Input {...p} name="dueDate" type="date" defaultValue={task?.dueDate ?? ''} />}
        </Field>
        <Field label="Projekt" error={errors.projectId} hint="Optional">
          {(p) => (
            <Select {...p} name="projectId" defaultValue={task ? (task.project?.id ?? '') : (defaultProjectId ?? '')}>
              <option value="">Kein Projekt</option>
              {projectOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priorität" error={errors.priority}>
          {(p) => (
            <Select {...p} name="priority" defaultValue={task?.priority ?? 'normal'}>
              {PRIORITIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Beschreibung" error={errors.description} className="sm:col-span-2">
          {(p) => <Textarea {...p} name="description" defaultValue={task?.description ?? ''} maxLength={4000} />}
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>
          {task ? 'Speichern' : 'Aufgabe erfassen'}
        </Button>
        {!task && (
          <Button variant="secondary" onClick={() => router.back()}>
            Abbrechen
          </Button>
        )}
      </div>
    </form>
  );
}
