'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';

import { OpsIcon } from '../../components/ops/ops-icon';
import { useOpsToast } from '../../components/ops/ops-toast';
import { PilotListPageHeader, PilotPage } from '../../components/pilot/list-page-chrome';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Field } from '../../components/ui/field';
import { Input } from '../../components/ui/input';
import { StatusBadge } from '../../components/ui/status-badge';
import { createAdminClient } from '../../lib/api';
import { cn } from '../../lib/cn';

const notificationItemSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  channel: z.string(),
  templateKey: z.string(),
  status: z.string(),
  title: z.string(),
  body: z.string(),
  href: z.string().nullable(),
  target: z.string(),
  createdAt: z.string(),
  sentAt: z.string().nullable(),
});

type NotificationItem = z.infer<typeof notificationItemSchema>;

const listNotificationsResponseSchema = z.object({
  items: z.array(notificationItemSchema),
  total: z.number(),
});

const sendNotificationResponseSchema = z.object({
  success: z.boolean(),
  id: z.string(),
  status: z.string(),
});

export default function NotificationsAdminPage() {
  const toast = useOpsToast();
  const [title, setTitle] = useState('BURGER HOME Fırsatı! 🔥');
  const [body, setBody] = useState('Smash burgerlerde bugün geçerli patates ikramın seni bekliyor.');
  const [target, setTarget] = useState<'all' | 'user'>('all');
  const [userId, setUserId] = useState('');
  const [href, setHref] = useState('/deals');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [history, setHistory] = useState<NotificationItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const fetchHistory = useCallback(async () => {
    try {
      setLoadingHistory(true);
      const client = createAdminClient();
      const res = await client.request({
        method: 'GET',
        path: 'admin/notifications',
        schema: listNotificationsResponseSchema,
      });
      setHistory(res.items);
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void fetchHistory();
    });
    return () => {
      active = false;
    };
  }, [fetchHistory]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error('Lütfen başlık ve bildirim metnini doldurun.');
      return;
    }

    try {
      setIsSubmitting(true);
      const client = createAdminClient();
      await client.request({
        method: 'POST',
        path: 'admin/notifications/send',
        schema: sendNotificationResponseSchema,
        body: {
          title: title.trim(),
          body: body.trim(),
          target,
          userId: target === 'user' && userId.trim() ? userId.trim() : undefined,
          href: href.trim() || null,
        },
      });

      toast.success('Bildirim başarıyla gönderildi ve cihazlara iletildi!');
      void fetchHistory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Bildirim gönderilemedi.';
      toast.error(`Hata: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PilotPage>
      <PilotListPageHeader
        title="Bildirim yönetimi"
        description="Müşteri mobil uygulamalarına anlık push bildirimi ve kampanya duyuruları gönderin."
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Card className="space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <OpsIcon name="send" /> Yeni push bildirimi gönder
          </h2>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <Field id="notif-target" label="Hedef kitle">
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['all', 'Tüm kullanıcılar (broadcast)'],
                    ['user', 'Belirli müşteri (user ID)'],
                  ] as const
                ).map(([value, label]) => (
                  <label
                    key={value}
                    htmlFor={`target-${value}`}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-sunken px-3 py-2.5 text-sm',
                      target === value && 'border-primary bg-primary/10',
                    )}
                  >
                    <input
                      id={`target-${value}`}
                      type="radio"
                      name="target"
                      value={value}
                      checked={target === value}
                      onChange={() => setTarget(value)}
                      className="accent-primary"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </Field>

            {target === 'user' ? (
              <Field id="notif-user-id" label="Müşteri ID (UUID)">
                <Input
                  id="notif-user-id"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="01900000-0000-7000-8000-000000000001"
                />
              </Field>
            ) : null}

            <Field id="notif-title-field" label="Bildirim başlığı">
              <Input
                id="notif-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Örn: Akşam menüsü indirimi! 🔥"
                maxLength={128}
                required
              />
            </Field>

            <Field id="notif-body-field" label="Bildirim metni">
              <textarea
                id="notif-body"
                className="min-h-[88px] w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-foreground"
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={500}
                required
              />
            </Field>

            <Field id="notif-href-field" label="Uygulama içi yönlendirme (deep link)">
              <select
                id="notif-href"
                className="min-h-10 w-full rounded-lg border border-border bg-surface-sunken px-3 text-sm"
                value={href}
                onChange={(e) => setHref(e.target.value)}
              >
                <option value="/">Ana sayfa</option>
                <option value="/deals">Fırsatlar &amp; kampanyalar (/deals)</option>
                <option value="/account/club">Burger Club (/account/club)</option>
                <option value="/orders">Siparişlerim (/orders)</option>
              </select>
            </Field>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              <OpsIcon name="send" />
              {isSubmitting ? 'Gönderiliyor…' : 'Şimdi bildirimi gönder'}
            </Button>
          </form>
        </Card>

        <Card className="space-y-3 p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
            <OpsIcon name="devices" /> Canlı telefon önizlemesi
          </h2>
          <p className="text-xs text-foreground-muted">
            Bildirim kullanıcının telefonunun kilit ekranında veya üst çekmecesinde böyle görünür.
          </p>
          <div className="rounded-2xl border-2 border-border-strong bg-[#0b0d11] p-4 shadow-lg">
            <div className="rounded-xl border border-border bg-surface-raised p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-primary">
                  <span>🍔</span> BURGER HOME
                </div>
                <div className="text-xs text-foreground-muted">Şimdi</div>
              </div>
              <div className="text-sm font-bold text-foreground">{title || 'Bildirim başlığı'}</div>
              <div className="mt-1 text-xs leading-snug text-foreground-muted">
                {body || 'Bildirim mesaj metni burada yer alır…'}
              </div>
              {href ? (
                <div className="mt-2 inline-block rounded bg-surface px-2 py-0.5 text-xs font-semibold text-foreground">
                  Yönlendirme: {href}
                </div>
              ) : null}
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-lg font-semibold text-foreground">Son gönderilen bildirimler</h2>
          <Button type="button" variant="secondary" size="sm" onClick={() => void fetchHistory()}>
            Yenile
          </Button>
        </div>

        {loadingHistory ? (
          <p className="p-6 text-center text-sm text-foreground-muted">Yükleniyor…</p>
        ) : history.length === 0 ? (
          <p className="p-6 text-center text-sm text-foreground-muted">
            Henüz gönderilmiş bildirim bulunmuyor.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-raised text-left text-xs font-semibold uppercase tracking-wide text-foreground-muted">
                  <th className="px-4 py-3">Başlık &amp; mesaj</th>
                  <th className="px-4 py-3">Hedef</th>
                  <th className="px-4 py-3">Kanal</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-4 py-3">Tarih</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3">
                      <div className="font-semibold">{item.title}</div>
                      <div className="mt-0.5 text-xs text-foreground-muted">{item.body}</div>
                      {item.href ? (
                        <span className="text-xs text-primary">Link: {item.href}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs uppercase">
                      {item.target === 'all'
                        ? 'Tüm müşteriler'
                        : `Kullanıcı: ${item.userId?.slice(0, 8)}…`}
                    </td>
                    <td className="px-4 py-3">{item.channel}</td>
                    <td className="px-4 py-3">
                      <StatusBadge tone={item.status === 'SENT' ? 'success' : 'warning'}>
                        {item.status === 'SENT' ? 'İletildi' : item.status}
                      </StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-foreground-muted">
                      {new Date(item.createdAt).toLocaleString('tr-TR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </PilotPage>
  );
}