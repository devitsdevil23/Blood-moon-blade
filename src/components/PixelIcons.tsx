// Crisp inline SVG pixel-art emblem & HUD combat icons (zero external assets).

export function TitleEmblem() {
  return (
    <div className="anim-slash-in flex flex-col items-center select-none pointer-events-none">
      <svg
        viewBox="0 0 420 128"
        className="w-[310px] sm:w-[390px] md:w-[440px] h-auto drop-shadow-[0_6px_0_rgba(12,4,18,0.95)]"
        aria-label="Blood Moon Blade"
      >
        {/* Pixelated crimson Blood Moon crest behind the slash */}
        <circle cx="210" cy="54" r="38" fill="#8b1228" />
        <circle cx="210" cy="54" r="32" fill="#e62e49" />
        <rect x="192" y="34" width="12" height="8" fill="#ff8f85" opacity="0.55" />
        <rect x="218" y="60" width="10" height="8" fill="#a8102d" opacity="0.6" />
        <rect x="184" y="58" width="14" height="6" fill="#a8102d" opacity="0.5" />

        {/* Dynamic pixel katana slash sweeping diagonally across the moon */}
        <polygon points="36,96 226,42 384,12 238,56" fill="#180a1d" />
        <polygon points="44,92 224,44 378,14 232,52" fill="#f7f0ff" />
        <polygon points="78,84 226,47 346,20 228,51" fill="#ffe169" />

        {/* Stylized katana hilt & tsuba on the right */}
        <rect x="332" y="21" width="6" height="16" transform="rotate(-14 335 29)" fill="#f7c948" stroke="#180a1d" strokeWidth="2" />
        <line x1="340" y1="24" x2="386" y2="12" stroke="#180a1d" strokeWidth="9" strokeLinecap="square" />
        <line x1="340" y1="24" x2="386" y2="12" stroke="#e62e49" strokeWidth="4" strokeDasharray="5 4" />

        {/* Stepped pixel-bold wordmark */}
        <text
          x="210"
          y="74"
          textAnchor="middle"
          fontFamily="ui-monospace, Consolas, monospace"
          fontSize="44"
          fontWeight="900"
          letterSpacing="5"
          fill="#f8f2ec"
          stroke="#140717"
          strokeWidth="9"
          paintOrder="stroke fill"
        >
          BLOOD MOON
        </text>
        <text
          x="210"
          y="112"
          textAnchor="middle"
          fontFamily="ui-monospace, Consolas, monospace"
          fontSize="28"
          fontWeight="900"
          letterSpacing="12"
          fill="#f7c948"
          stroke="#140717"
          strokeWidth="7"
          paintOrder="stroke fill"
        >
          BLADE
        </text>
      </svg>
    </div>
  );
}

export function KatanaIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
      <path d="M4 20L19 5" stroke="#ffe169" strokeWidth="2.8" />
      <path d="M5 19L19 5" stroke="#ffffff" strokeWidth="1.4" />
      <path d="M7 13L11 17" stroke="#f7c948" strokeWidth="2.4" />
      <path d="M4 20L2.5 21.5" stroke="#e62e49" strokeWidth="3" />
    </svg>
  );
}

export function DashIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
      <path d="M3 8h10M5 12h12M3 16h8" stroke="#f6efe9" />
      <path d="M14 6l6 6-6 6" stroke="#ff6b81" strokeWidth="2.6" />
    </svg>
  );
}

export function ParryIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3z" fill="rgba(247,201,72,0.22)" stroke="#f7c948" strokeWidth="2.2" />
      <path d="M9 12l6-4M15 12l-6 4" stroke="#fff" strokeWidth="2.2" />
    </svg>
  );
}

export function JumpIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#f6efe9" strokeWidth="2.4" strokeLinecap="square">
      <path d="M12 19V6" />
      <path d="M6 12l6-6 6 6" stroke="#5ef2a8" />
    </svg>
  );
}

export function KunaiIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <polygon points="18,4 14,13 11,10" fill="#f6efe9" stroke="#180a1d" strokeWidth="1.2" />
      <line x1="12" y1="12" x2="6" y2="18" stroke="#e62e49" strokeWidth="2.4" />
      <circle cx="5" cy="19" r="2.2" stroke="#f7c948" strokeWidth="2" />
    </svg>
  );
}

export function FireIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M12 3c1 4 6 6 6 11a6 6 0 11-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-8z" fill="#ff5d2e" stroke="#ffe169" strokeWidth="1.4" />
    </svg>
  );
}

export function LightningIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <polygon points="14,2 5,13 11,13 10,22 19,10 13,10" fill="#52dcff" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}

export function WindIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="#5ef2a8" strokeWidth="2.2" strokeLinecap="round">
      <path d="M4 9h11a3 3 0 10-3-3" />
      <path d="M3 14h15a3 3 0 11-3 3" />
      <path d="M6 19h5" />
    </svg>
  );
}

export function CloneIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <circle cx="8.5" cy="8" r="3" fill="#a76bff" opacity="0.7" />
      <path d="M3.5 19c0-3.2 2.2-5.5 5-5.5s5 2.3 5 5.5" fill="#a76bff" opacity="0.7" />
      <circle cx="15" cy="7" r="3.2" fill="#f6efe9" />
      <path d="M9.5 19.5c0-3.5 2.5-6 5.5-6s5.5 2.5 5.5 6" fill="#f6efe9" stroke="#a76bff" strokeWidth="1.2" />
    </svg>
  );
}

export function LockIcon({ active, className = 'w-5 h-5' }: { active: boolean; className?: string }) {
  const c = active ? '#f7c948' : '#d6c3d2';
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke={c} strokeWidth="2">
      <circle cx="12" cy="12" r="6" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <circle cx="12" cy="12" r="1.5" fill={c} />
    </svg>
  );
}

export function MuteIcon({ muted, className = 'w-4 h-4' }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2">
      <polygon points="4,9 9,9 14,5 14,19 9,15 4,15" fill="currentColor" />
      {muted ? (
        <path d="M18 9l4 6M22 9l-4 6" stroke="#ff5d6c" />
      ) : (
        <path d="M18 8c1.5 1.5 1.5 6.5 0 8M20.8 5.5c3 3 3 10 0 13" />
      )}
    </svg>
  );
}

export function PauseIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <rect x="6" y="4" width="4.5" height="16" />
      <rect x="13.5" y="4" width="4.5" height="16" />
    </svg>
  );
}
