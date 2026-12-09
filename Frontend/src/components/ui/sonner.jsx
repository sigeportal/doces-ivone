import { useTheme } from '@/hooks/useTheme';
import { Toaster as Sonner } from 'sonner';

const Toaster = ({ ...props }) => {
  const { theme = 'light' } = useTheme();

  return (
    <Sonner
      theme={theme}
      richColors
      closeButton
      position="top-right"
      style={{ zIndex: 120 }}
      toastOptions={{
        classNames: {
          toast:
            'group toast bg-card text-foreground border-border shadow-xl rounded-xl',
          description: 'text-muted-foreground text-xs',
          actionButton: 'bg-primary text-primary-foreground',
          cancelButton: 'bg-muted text-muted-foreground',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
