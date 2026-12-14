// Gold line art: a cake on a stand that draws itself (decoration, hidden from screen readers).
export default function CakeArt() {
  return (
    <svg className="art draw cake-art" viewBox="0 0 80 66" aria-hidden="true">
      <g className="stand">
        <path pathLength={1} d="M8 50 Q40 56 72 50" />
        <path pathLength={1} d="M40 53 V60" />
        <path pathLength={1} d="M29 62 Q40 58 51 62" />
      </g>
      <g className="cake">
        <path pathLength={1} d="M18 31 V49" />
        <path pathLength={1} d="M62 31 V49" />
        <path pathLength={1} d="M18 31 Q40 23 62 31 Q40 37 18 31Z" />
      </g>
      <g className="drips">
        <path
          className="soft"
          pathLength={1}
          d="M18 33 q2.75 7 5.5 0 q2.75 9 5.5 0 q2.75 5 5.5 0 q2.75 8 5.5 0 q2.75 6 5.5 0 q2.75 9 5.5 0 q2.75 5 5.5 0 q2.75 7 5.5 0"
        />
      </g>
      <g className="top">
        <circle pathLength={1} cx="28" cy="28" r="1.6" />
        <circle pathLength={1} cx="52" cy="28" r="1.6" />
        <circle pathLength={1} cx="40" cy="22" r="3.2" />
        <path pathLength={1} d="M40 19 q2 -7 8 -9" />
      </g>
    </svg>
  )
}
