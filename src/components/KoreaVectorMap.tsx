export function KoreaVectorMap() {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full select-none bg-[#DCE8F5]"
      aria-label="대한민국 지도 배경"
    >
      <defs>
        <pattern id="mapGrid" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#C5D8EC" strokeWidth="0.18" />
        </pattern>
        <filter id="landShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="0.8" stdDeviation="0.9" floodColor="#64748B" floodOpacity="0.25" />
        </filter>
      </defs>

      {/* 해양 격자 */}
      <rect x="0" y="0" width="100" height="100" fill="url(#mapGrid)" />

      {/* 한반도 남한 본토 벡터 실루엣 */}
      <path
        d="M 38 14 L 46 13 L 52 15 L 58 20 L 63 29 L 68 38 L 72 48 L 73 59 L 74 68 L 72 78 L 66 83 L 59 86 L 52 84 L 46 86 L 39 85 L 34 81 L 31 74 L 30 65 L 32 56 L 34 48 L 31 40 L 29 33 L 33 27 L 36 21 Z"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="0.45"
        filter="url(#landShadow)"
      />

      {/* 제주도 */}
      <ellipse
        cx="38"
        cy="93"
        rx="4.8"
        ry="2.2"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="0.4"
        filter="url(#landShadow)"
      />

      {/* 주요 권역 경계선 */}
      <path
        d="M 31 35 Q 48 39 67 36 M 33 50 Q 52 53 71 49 M 32 65 Q 51 64 73 66 M 47 14 Q 49 40 50 62 Q 52 75 52 84"
        fill="none"
        stroke="#CBD5E1"
        strokeWidth="0.28"
        strokeDasharray="1 0.8"
      />

      {/* 주요 도시 라벨 */}
      <g className="font-sans" fill="#64748B" fontSize="2.2" fontWeight="600">
        <text x="41" y="21" textAnchor="middle">
          서울
        </text>
        <text x="27" y="31" textAnchor="middle">
          인천
        </text>
        <text x="53" y="45" textAnchor="middle">
          성남
        </text>
        <text x="44" y="57" textAnchor="middle">
          대전
        </text>
        <text x="57" y="69" textAnchor="middle">
          대구
        </text>
        <text x="64" y="81" textAnchor="middle">
          부산
        </text>
        <text x="38" y="96.5" textAnchor="middle" fontSize="1.8">
          제주
        </text>
      </g>
    </svg>
  );
}
