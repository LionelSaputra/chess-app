import type { PieceSymbol } from 'chess.js';
import type { PieceColor } from '../types/chess';

interface ChessPieceProps {
  type: PieceSymbol;
  color: PieceColor;
  className?: string;
}

/** Crisp, offline-ready Staunton-inspired SVG chess pieces (MIT/custom original paths). */
export function ChessPiece({ type, color, className = 'w-full h-full' }: ChessPieceProps) {
  const isWhite = color === 'w';
  const fill = isWhite ? '#f8f6f0' : '#23201e';
  const stroke = isWhite ? '#1e1b18' : '#11100f';
  const detail = isWhite ? '#2c2824' : '#d6d1c7';

  return (
    <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
      {type === 'p' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 9a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z" />
          <path d="M17.5 21.5c0-2 2.2-3.5 5-3.5s5 1.5 5 3.5c0 1.4-.9 2.6-2.1 3.2 2.2 1.8 3.6 5.2 4.1 8.8H15.5c.5-3.6 1.9-7 4.1-8.8-1.2-.6-2.1-1.8-2.1-3.2z" />
          <path d="M12.5 37.5h20v-3c0-1.1-.9-2-2-2h-16c-1.1 0-2 .9-2 2v3z" />
        </g>
      )}

      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 9h4v3h5V9h5v3h5V9h4v7l-3 2.5H14L11 16V9z" />
          <path d="M14 18.5h17v11.5H14V18.5z" />
          <path d="M12 30h21l1.5 3.5h-24L12 30z" />
          <path d="M10.5 33.5h24v4h-24v-4z" />
          <path d="M14 18.5h17M14 30h17" stroke={detail} strokeWidth="1.1" fill="none" />
        </g>
      )}

      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 27H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1.2" fill={detail} stroke="none" />
          <path d="M11.5 37h26v2.5h-26V37z" />
        </g>
      )}

      {type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.5" />
          <path d="M15 31c3.4-1 11.6-1 15 0 1.4-2.5 2.5-5.5 2.5-8.5 0-5.8-4.5-10.5-10-11.5-5.5 1-10 5.7-10 11.5 0 3 1.1 6 2.5 8.5z" />
          <path d="M17.5 20.5h10M22.5 15.5v10" stroke={detail} strokeWidth="1.5" fill="none" />
          <path d="M13 33.5h19v-2.5H13v2.5z" />
          <path d="M9.5 37.5c3.5-2 7.5-2.5 13-2.5s9.5.5 13 2.5l-1.5 2c-3.5-1.5-7-2-11.5-2s-8 .5-11.5 2l-1.5-2z" />
        </g>
      )}

      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7" cy="13" r="2.2" />
          <circle cx="14.5" cy="9.5" r="2.2" />
          <circle cx="22.5" cy="8" r="2.2" />
          <circle cx="30.5" cy="9.5" r="2.2" />
          <circle cx="38" cy="13" r="2.2" />
          <path d="M9 28c6.5-1.5 20.5-1.5 27 0l2.5-12.5L31 23l-.5-11.5-5.5 11L22.5 10.5 20 22.5l-5.5-11L14 23 6.5 15.5 9 28z" />
          <path d="M9 28c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5 1.5 1.5 10.5 1.5 12 1.5s10.5 0 12-1.5c0 0 0-1.5-1.5-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-6.5-1.5-20.5-1.5-27 0z" />
          <path d="M11.5 32.5c5-1 17-1 22 0M12 36c5.5-1 15.5-1 21 0" stroke={detail} strokeWidth="1.2" fill="none" />
        </g>
      )}

      {type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.5V6M20 8.5h5" stroke={stroke} strokeWidth="2" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-2.5-7.5-12-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" stroke={detail} strokeWidth="1.2" fill="none" />
        </g>
      )}
    </svg>
  );
}
