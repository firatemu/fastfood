import Link from 'next/link';

import { OpsIcon } from '../components/ops/ops-icon';
import { Button } from '../components/ui/button';

export default function AdminNotFoundPage() {
  return (
    <div className="flex min-h-[68vh] flex-col items-center justify-center px-6 py-16 text-center">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface-raised p-8 shadow-md">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface-sunken text-primary">
          <OpsIcon name="explore_off" />
        </div>
        <p className="font-mono text-xs font-semibold tracking-widest text-primary uppercase">
          Hata 404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
          Sayfa bulunamadı
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-foreground-muted">
          Aradığınız yönetim sayfası taşınmış, kaldırılmış veya bağlantı adresi hatalı olabilir.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild variant="primary" size="md">
            <Link href="/">
              <OpsIcon name="dashboard" />
              Genel bakışa dön
            </Link>
          </Button>
          <Button asChild variant="secondary" size="md">
            <Link href="/catalog/products">
              <OpsIcon name="fastfood" />
              Ürün kataloğu
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
