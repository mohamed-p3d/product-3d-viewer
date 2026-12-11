import { useEffect, useRef } from 'react'
import { SearchIcon, XIcon } from './Icons'

export default function SearchBar({ value, onChange, onSubmit, loading, placeholder }) {
  const ref = useRef(null)
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); ref.current?.blur(); onSubmit?.() }}
      className="glass flex items-center gap-2 rounded-2xl px-3 py-2.5"
    >
      <span className="text-slate-500 dark:text-slate-400">{loading ? <Spinner /> : <SearchIcon />}</span>
      <input
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || "Search any product…"}
        className="min-w-0 flex-1 bg-transparent text-[14px] font-medium outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
        autoComplete="off"
        spellCheck="false"
      />
      {value ? (
        <button type="button" onClick={() => onChange('')} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Clear">
          <XIcon />
        </button>
      ) : null}
    </form>
  )
}

function Spinner() {
  return <span className="block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
}
