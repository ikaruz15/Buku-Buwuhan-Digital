import { useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { EventSideLabels, Guest } from '../types/buwuhan';

interface GuestAutocompleteProps {
  value: string;
  guests: Guest[];
  sideLabels: EventSideLabels;
  onChange: (nextName: string) => void;
  onSelectGuest: (guest: Guest) => void;
  selectedGuestId: string;
  onClearSelection: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function GuestAutocomplete({
  value,
  guests,
  sideLabels,
  onChange,
  onSelectGuest,
  selectedGuestId,
  onClearSelection,
  inputRef,
}: GuestAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const blurTimerRef = useRef<number | null>(null);

  const matches = useMemo(() => {
    const keyword = value.trim().toLowerCase();
    if (!keyword || guests.length === 0) return [];
    return guests
      .filter(
        (g) =>
          g.fullNameLower.includes(keyword) ||
          (g.aliasLower || g.alias?.toLowerCase() || '').includes(keyword) ||
          g.address.toLowerCase().includes(keyword),
      )
      .slice(0, 6);
  }, [value, guests]);

  const showDropdown = open && matches.length > 0 && !selectedGuestId;

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          id="donorName"
          type="text"
          value={value}
          onChange={(e) => {
            if (selectedGuestId) onClearSelection();
            onChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            blurTimerRef.current = window.setTimeout(() => setOpen(false), 150);
          }}
          placeholder="Cari nama / alias tamu atau ketik bebas..."
          autoComplete="off"
          maxLength={100}
          className="w-full min-h-[48px] pl-10 pr-10 py-2.5 bg-white border border-stone-300 focus:border-emerald-900 focus:outline-none rounded-lg text-base text-stone-900 placeholder:text-stone-400 transition-colors"
        />
        {value && (
          <button
            type="button"
            aria-label="Hapus nama"
            onMouseDown={(e) => {
              e.preventDefault();
              if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
              onClearSelection();
              onChange('');
              inputRef?.current?.focus();
            }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center absolute right-1 text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showDropdown && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 bg-white border border-stone-300 rounded-lg divide-y divide-stone-100 overflow-hidden"
        >
          {matches.map((guest) => (
            <li key={guest.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (blurTimerRef.current) window.clearTimeout(blurTimerRef.current);
                  onSelectGuest(guest);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-3 min-h-[48px] hover:bg-stone-50 active:bg-stone-100 transition-colors cursor-pointer"
              >
                <div className="text-sm font-medium text-stone-900">
                  {guest.fullName}
                  {guest.alias && (
                    <span className="ml-1.5 text-xs font-normal text-stone-500">({guest.alias})</span>
                  )}
                  {guest.hasGivenGift && (
                    <span className="ml-2 text-xs font-normal text-stone-500">· Sudah tercatat</span>
                  )}
                </div>
                <div className="text-xs text-stone-500 mt-0.5 truncate">
                  {sideLabels[guest.side]}
                  {guest.attendanceStatus
                    ? ` · ${guest.attendanceStatus === 'sendiri' ? 'Sendiri' : 'Sekalian'}`
                    : ''}
                  {guest.categoryName ? ` · ${guest.categoryName}` : ''}
                  {guest.address ? ` · ${guest.address}` : ''}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
