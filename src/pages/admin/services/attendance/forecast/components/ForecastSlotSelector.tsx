import { type UnderlineTabOption, UnderlineTabs } from '@/components/ui';
import type { TimeSlot } from '@/hooks/domain/members';

export type ForecastSlot = TimeSlot | 'ALL';

export type ForecastSlotSelectorProps = {
  activeSlot: ForecastSlot;
  onChangeSlot: (slot: ForecastSlot) => void;
};

const SLOT_OPTIONS: UnderlineTabOption<ForecastSlot>[] = [
  { value: 'ALL', label: 'All Sunday Slots' },
  { value: '9AM', label: '9:00 AM' },
  { value: '12NN', label: '12:00 NN' },
  { value: '3PM', label: '3:00 PM' },
];

export function ForecastSlotSelector({ activeSlot, onChangeSlot }: ForecastSlotSelectorProps) {
  return (
    <UnderlineTabs<ForecastSlot>
      value={activeSlot}
      onChange={onChangeSlot}
      options={SLOT_OPTIONS}
      ariaLabel="Forecast time slots"
    />
  );
}
