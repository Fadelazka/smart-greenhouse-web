import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Moon, Sun } from 'lucide-react';
import { TIME_OF_DAY_KEY, type TimeOfDay } from './timeOfDay';

const OPTIONS: Array<{
  value: TimeOfDay;
  label: string;
  tooltip: string;
  Icon: typeof Sun;
}> = [
  { value: 'day', label: 'Siang', tooltip: 'Mode Siang', Icon: Sun },
  { value: 'night', label: 'Malam', tooltip: 'Mode Malam', Icon: Moon },
];

/**
 * Segmented control kecil untuk mengganti mode siang/malam.
 *
 * Tombol memakai `aria-pressed`, bukan `aria-selected`, karena keduanya bukan
 * tab: tidak ada panel yang muncul di bawahnya. `aria-pressed` announcing
 * state on/off jauh lebih tepat untuk kontrol berbentuk tombol.
 */
export function TimeOfDayToggle({
  value,
  onChange,
}: {
  value: TimeOfDay;
  onChange: (next: TimeOfDay) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Mode pencahayaan"
      className="flex h-10 items-center gap-1 rounded-full bg-white p-1 shadow-[0_6px_20px_-10px_rgba(2,6,23,0.55)] ring-1 ring-black/5"
    >
      {OPTIONS.map(({ value: option, label, tooltip, Icon }) => {
        const active = option === value;

        return (
          <Tooltip key={option}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onChange(option)}
                aria-pressed={active}
                aria-label={tooltip}
                data-active={active}
                data-testid={`viz-time-${option}`}
                className="flex size-8 items-center justify-center rounded-full transition-colors duration-200
                  data-[active=true]:bg-[color:var(--color-canopy)]/15
                  data-[active=true]:text-[color:var(--color-canopy)]
                  text-[color:var(--color-fg-subtle)]
                  hover:bg-black/5 hover:text-[color:var(--color-fg)]
                  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--color-canopy)]"
              >
                <Icon
                  className="size-[18px]"
                  strokeWidth={active ? 2.4 : 2}
                  aria-hidden="true"
                />
                <span className="sr-only">{label}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{tooltip}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

export { TIME_OF_DAY_KEY };