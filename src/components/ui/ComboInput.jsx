import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Campo combinável (texto livre + lista de opções) que sempre permite reabrir todas as opções
 * mesmo após já haver um valor preenchido, evitando a limitação do <datalist> nativo.
 */
export function ComboInput({
  id,
  value = '',
  onChange,
  options = [],
  placeholder = '',
  className = '',
  inputClassName = '',
}) {
  const [open, setOpen] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listboxId = useId();

  const normalizedValue = normalizeText(value);

  const visibleOptions = useMemo(() => {
    if (!isFiltering || !normalizedValue) {
      return options;
    }
    const filtered = options.filter((opt) => normalizeText(opt).includes(normalizedValue));
    return filtered.length > 0 ? filtered : options;
  }, [options, isFiltering, normalizedValue]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setIsFiltering(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleSelect = (option) => {
    onChange(option);
    setOpen(false);
    setIsFiltering(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleToggleButton = () => {
    if (open) {
      setOpen(false);
      setIsFiltering(false);
      setActiveIndex(-1);
    } else {
      setOpen(true);
      setIsFiltering(false);
      setActiveIndex(-1);
      inputRef.current?.focus();
    }
  };

  const handleInputChange = (event) => {
    onChange(event.target.value);
    setOpen(true);
    setIsFiltering(true);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setIsFiltering(false);
        setActiveIndex(0);
      } else {
        setActiveIndex((prev) => (prev + 1 < visibleOptions.length ? prev + 1 : 0));
      }
      return;
    }

    if (event.key === 'ArrowUp' && open) {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 >= 0 ? prev - 1 : visibleOptions.length - 1));
      return;
    }

    if (event.key === 'Enter' && open && activeIndex >= 0 && visibleOptions[activeIndex]) {
      event.preventDefault();
      handleSelect(visibleOptions[activeIndex]);
      return;
    }

    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setIsFiltering(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onChange={handleInputChange}
        onFocus={() => {
          setOpen(true);
          setIsFiltering(false);
        }}
        onClick={() => {
          if (!open) {
            setOpen(true);
            setIsFiltering(false);
          }
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full rounded-[6px] border border-brand-stone bg-brand-white pl-3 pr-9 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none ${inputClassName}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Mostrar opções"
        onMouseDown={(e) => e.preventDefault()}
        onClick={handleToggleButton}
        className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-brand-muted hover:text-brand-black cursor-pointer"
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.75}
        />
      </button>

      {open && visibleOptions.length > 0 ? (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-[80] max-h-52 overflow-y-auto rounded-[6px] border border-brand-stone bg-brand-white py-1 shadow-[0_6px_20px_rgba(13,13,13,0.12)]"
        >
          {visibleOptions.map((opt, idx) => {
            const isSelected = normalizeText(opt) === normalizedValue && normalizedValue !== '';
            const isActive = idx === activeIndex;
            return (
              <li
                key={opt}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(opt);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex items-center justify-between gap-2 px-3 py-2 text-[14px] cursor-pointer ${
                  isActive
                    ? 'bg-surface-subtle text-brand-black'
                    : isSelected
                      ? 'bg-brand-ivory/75 text-brand-black font-medium'
                      : 'text-brand-graphite hover:bg-surface-subtle/70'
                }`}
              >
                <span className="truncate">{opt}</span>
                {isSelected ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-brand-accent" strokeWidth={2} />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
