import { Button } from './button';

export type ErrorStateProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
};

export function ErrorState({ title = 'Bir hata oluştu', message, onRetry }: ErrorStateProps) {
  return (
    <div className="rounded-lg border border-danger/30 bg-danger/5 p-6 text-center">
      <h3 className="text-base font-semibold text-danger">{title}</h3>
      <p className="mt-2 text-sm text-foreground-muted">{message}</p>
      {onRetry ? (
        <Button className="mt-4" variant="secondary" onClick={onRetry}>
          Yeniden dene
        </Button>
      ) : null}
    </div>
  );
}
