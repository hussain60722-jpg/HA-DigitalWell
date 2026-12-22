import { useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import {
  ALL_INDIAN_CITIES,
  DEFAULT_LOCATION,
  INDIAN_CITIES_BY_STATE,
  INDIAN_COLLEGES,
  INDIAN_STATES,
  findStateForCity,
  type IndianCollege,
} from '../data/indianColleges';

interface CollegePickerProps {
  collegeName: string;
  city: string;
  state: string;
  onChange: (next: { college_name: string; city: string; state: string }) => void;
}

export function CollegePicker({ collegeName, city, state, onChange }: CollegePickerProps) {
  const [open, setOpen] = useState(false);

  const suggestions = useMemo(() => {
    const q = collegeName.trim().toLowerCase();
    const cityLower = city.trim().toLowerCase();

    if (q) {
      const matched = INDIAN_COLLEGES.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q) ||
          c.type.toLowerCase().includes(q)
      );
      return matched
        .sort((a, b) => {
          const aCity = cityLower && a.city.toLowerCase() === cityLower ? 0 : 1;
          const bCity = cityLower && b.city.toLowerCase() === cityLower ? 0 : 1;
          if (aCity !== bCity) return aCity - bCity;
          const aState = state && a.state === state ? 0 : 1;
          const bState = state && b.state === state ? 0 : 1;
          return aState - bState;
        })
        .slice(0, 15);
    }

    // Empty query: prioritize selected City, then selected State, then default Madanapalle/AP
    return [...INDIAN_COLLEGES]
      .sort((a, b) => {
        const score = (c: IndianCollege) => {
          if (cityLower && c.city.toLowerCase() === cityLower) return 0;
          if (state && c.state === state) return 1;
          if (c.city === DEFAULT_LOCATION.city) return 2;
          return 3;
        };
        return score(a) - score(b);
      })
      .slice(0, 15);
  }, [collegeName, city, state]);

  const citySuggestions = useMemo(() => {
    if (state && INDIAN_CITIES_BY_STATE[state]) {
      return INDIAN_CITIES_BY_STATE[state];
    }
    return ALL_INDIAN_CITIES.map((item) => item.city);
  }, [state]);

  const selectCollege = (college: IndianCollege) => {
    onChange({
      college_name: college.name,
      city: college.city,
      state: college.state,
    });
    setOpen(false);
  };

  const handleCityChange = (nextCity: string) => {
    const matchedState = findStateForCity(nextCity);
    onChange({
      college_name: collegeName,
      city: nextCity,
      state: matchedState || state,
    });
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label
            htmlFor="college-name-search"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            College / University name (India)
          </label>
          <button
            type="button"
            onClick={() =>
              onChange({
                college_name: collegeName,
                city: DEFAULT_LOCATION.city,
                state: DEFAULT_LOCATION.state,
              })
            }
            className="text-[11px] font-medium text-indigo-600 dark:text-cyan-400 hover:underline whitespace-nowrap shrink-0"
          >
            Use {DEFAULT_LOCATION.city}, AP
          </button>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="college-name-search"
            type="text"
            required
            value={collegeName}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 180)}
            onChange={(e) => {
              onChange({ college_name: e.target.value, city, state });
              setOpen(true);
            }}
            placeholder="Search Madanapalle, AP, or any Indian college (e.g. MITS, SVU, IIT)..."
            autoComplete="off"
            className="w-full pl-9 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {open && suggestions.length > 0 && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1.5 w-full max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl divide-y divide-slate-100 dark:divide-slate-800"
          >
            {suggestions.map((c) => (
              <li key={`${c.name}-${c.city}`}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectCollege(c)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white leading-snug">
                    {c.name}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>
                      {c.city}, {c.state} · {c.type}
                    </span>
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="college-city" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            City / Town (All India)
          </label>
          <input
            id="college-city"
            list="indian-city-options"
            type="text"
            value={city}
            onChange={(e) => handleCityChange(e.target.value)}
            placeholder="e.g. Madanapalle, Tirupati, Hyderabad..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <datalist id="indian-city-options">
            {citySuggestions.map((ct) => (
              <option key={ct} value={ct} />
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="college-state" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            State / Union Territory
          </label>
          <select
            id="college-state"
            value={state}
            onChange={(e) => onChange({ college_name: collegeName, city, state: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">Select state / UT</option>
            {INDIAN_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Default location: {DEFAULT_LOCATION.city}, {DEFAULT_LOCATION.state}. Don&apos;t see your college? Type its full name and choose any city/state across India.
      </p>
    </div>
  );
}
