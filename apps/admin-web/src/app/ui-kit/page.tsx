'use client';

import { notFound } from 'next/navigation';
import { useState } from 'react';

import {
  Button,
  Card,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  DataGrid,
  EmptyState,
  Field,
  FormLayout,
  IconButton,
  Input,
  KpiCard,
  Menu,
  MenuItem,
  PageHeader,
  Pagination,
  Select,
  SelectItem,
  StatusBadge,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  ToastPlaceholder,
  Tooltip,
  TooltipProvider,
} from '../../components/ui';

const sampleColumns = [
  { accessorKey: 'name', header: 'Ad' },
  { accessorKey: 'role', header: 'Rol' },
];

const sampleData = [
  { name: 'Deniz', role: 'Şube yöneticisi' },
  { name: 'Ece', role: 'Operasyon' },
];

export default function UiKitPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [page, setPage] = useState(1);

  return (
    <TooltipProvider>
      <div className="mx-auto max-w-5xl space-y-8 p-spacing-page font-sans">
        <PageHeader
          title="Admin UI Kit"
          description="Kurumsal bileşen önizlemesi (yalnızca geliştirme)."
          actions={
            <Button variant="secondary" onClick={() => setConfirmOpen(true)}>
              Onay diyaloğu
            </Button>
          }
        />

        <section className="grid gap-4 md:grid-cols-3">
          <KpiCard label="Günlük sipariş" value="128" detail="Canlı veri yok — örnek" />
          <KpiCard label="Net ciro" value="₺42.180,00" />
          <Card>
            <CardHeader>Durumlar</CardHeader>
            <div className="flex flex-wrap gap-2">
              <StatusBadge tone="primary">Seçili</StatusBadge>
              <StatusBadge tone="success">Tamam</StatusBadge>
              <StatusBadge tone="warning">Bekliyor</StatusBadge>
              <StatusBadge tone="danger">Hata</StatusBadge>
            </div>
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Formlar</h2>
          <FormLayout columns={2}>
            <Field id="ui-kit-name" label="Ad">
              <Input id="ui-kit-name" placeholder="Örnek" />
            </Field>
            <Field id="ui-kit-branch" label="Şube">
              <Select value="merkez" onValueChange={() => undefined} placeholder="Şube seç">
                <SelectItem value="merkez">Merkez</SelectItem>
                <SelectItem value="kadikoy">Kadıköy</SelectItem>
              </Select>
            </Field>
          </FormLayout>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox defaultChecked /> Bildirim
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch defaultChecked /> Aktif
            </label>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Tablolar</h2>
          <DataGrid data={sampleData} columns={sampleColumns} />
          <Pagination page={page} pageCount={5} onPageChange={setPage} />
        </section>

        <section className="space-y-4">
          <Tabs defaultValue="tab-a">
            <TabsList>
              <TabsTrigger value="tab-a">Sekme A</TabsTrigger>
              <TabsTrigger value="tab-b">Sekme B</TabsTrigger>
            </TabsList>
            <TabsContent value="tab-a">Sekme A içeriği</TabsContent>
            <TabsContent value="tab-b">Sekme B içeriği</TabsContent>
          </Tabs>
        </section>

        <section className="flex flex-wrap items-center gap-3">
          <Button>Birincil</Button>
          <Button variant="secondary">İkincil</Button>
          <Tooltip content="Kısayol">
            <IconButton label="Ayarlar">⚙</IconButton>
          </Tooltip>
          <Menu trigger={<Button variant="ghost">Menü</Button>}>
            <MenuItem>Dışa aktar</MenuItem>
            <MenuItem>Yenile</MenuItem>
          </Menu>
        </section>

        <EmptyState title="Boş liste" description="Örnek empty state" />
        <ToastPlaceholder message="Örnek toast yüzeyi" />

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="İşlemi onayla"
          description="Bu yalnızca UI kit örneğidir."
          onConfirm={() => undefined}
        />
      </div>
    </TooltipProvider>
  );
}
