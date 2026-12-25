import React from 'react';

// A single scalable illustration. The waveform reacts only to the active
// session's audio level. It never samples the visitor's microphone.
const bars = [6,12,21,13,29,54,34,19,43,80,104,61,36,57,87,54,27,43,61,32,19,27,13,8,5];

export default function VoiceOrb({ speaking = false, connecting = false }) {
  return (
    <div className="voice-orb" aria-hidden="true" data-speaking={speaking} data-connecting={connecting}>
      <svg viewBox="0 0 480 480" fill="none" focusable="false">
        <defs>
          <clipPath id="j-globe"><circle cx="240" cy="240" r="197"/></clipPath>
          <linearGradient id="j-cloud" x2=".35" y2="1">
            <stop stopColor="#adf9ff"/><stop offset=".19" stopColor="#71c6ff"/>
            <stop offset=".49" stopColor="#7866fc"/><stop offset=".78" stopColor="#c783ff"/>
            <stop offset="1" stopColor="#ffddd7"/>
          </linearGradient>
          <radialGradient id="j-coral" cx=".9" cy=".34" r=".6">
            <stop stopColor="#fff0d9"/><stop offset=".28" stopColor="#ffb4ca"/>
            <stop offset=".67" stopColor="#f285ff" stopOpacity=".87"/><stop offset="1" stopColor="#c27af9" stopOpacity="0"/>
          </radialGradient>
          <linearGradient id="j-blue" x1=".14" y1="0" x2=".61" y2=".9">
            <stop stopColor="#d5fbff"/><stop offset=".26" stopColor="#7cbfff"/><stop offset=".5" stopColor="#6e83ff"/>
            <stop offset=".78" stopColor="#472bea"/><stop offset="1" stopColor="#a677ff"/>
          </linearGradient>
          <linearGradient id="j-violet" x1=".3" y1=".9" x2=".68" y2=".14">
            <stop stopColor="#89faff"/><stop offset=".11" stopColor="#7fc4ff"/>
            <stop offset=".39" stopColor="#422cff"/><stop offset=".54" stopColor="#6038fe"/>
            <stop offset=".78" stopColor="#ac60ff"/><stop offset="1" stopColor="#ffd4fa"/>
          </linearGradient>
          <linearGradient id="j-silk" x1=".27" y1=".19" x2=".78" y2=".89">
            <stop stopColor="white"/><stop offset=".18" stopColor="#90e9ff"/>
            <stop offset=".38" stopColor="#9197ff"/><stop offset=".56" stopColor="#c37eff"/>
            <stop offset=".75" stopColor="#ffb0eb"/><stop offset=".91" stopColor="#ffdfc7"/><stop offset="1" stopColor="white"/>
          </linearGradient>
          <radialGradient id="j-edge">
            <stop offset=".68" stopColor="#6b4efb" stopOpacity="0"/><stop offset=".91" stopColor="#3f1eca" stopOpacity=".13"/>
            <stop offset=".983" stopColor="#fff" stopOpacity=".27"/><stop offset="1" stopColor="white" stopOpacity=".77"/>
          </radialGradient>
          <linearGradient id="j-flare" x1="0" y1="0" x2=".65" y2="1">
            <stop stopColor="#fff"/><stop offset=".25" stopColor="white" stopOpacity=".46"/><stop offset=".7" stopColor="white" stopOpacity="0"/>
          </linearGradient>
          <filter id="j-soft" x="-.3" y="-.3" width="1.6" height="1.6"><feGaussianBlur stdDeviation="10"/></filter>
        </defs>
        <g stroke="white" strokeOpacity=".82">
          <circle cx="240" cy="240" r="217"/><circle cx="240" cy="240" r="239" strokeOpacity=".55"/>
        </g>
        <g clipPath="url(#j-globe)">
          <circle cx="240" cy="240" r="197" fill="url(#j-cloud)"/>
          <circle cx="240" cy="240" r="197" fill="url(#j-coral)"/>
          <path d="M-10 137Q128 6 258 156T461 194L426 384 48 416Z" fill="url(#j-blue)" filter="url(#j-soft)"/>
          <path d="M21 105C138 39 226 274 350 204S426 103 469 171L397 350 127 439 11 299Z" fill="url(#j-blue)"/>
          <path d="M33 197C107 229 104 373 263 241S409 108 458 126L449 324Q323 271 174 378T33 197Z" fill="url(#j-violet)"/>
          <path d="M35 213C113 235 115 376 259 246S421 112 463 153" stroke="#ecf5ff" strokeOpacity=".72" strokeWidth="9" filter="url(#j-soft)"/>
          <path d="M29 124C136 39 245 315 392 187S427 426 277 434C142 456 32 351 29 124Z" fill="url(#j-blue)" opacity=".49"/>
          <path d="M30 274C134 458 253 349 346 270Q415 204 456 208L431 450H49Z" fill="url(#j-silk)"/>
          <path d="M22 240C116 458 294 349 348 283Q419 196 451 225Q386 226 370 267C321 385 89 474 22 240Z" fill="url(#j-flare)"/>
          <path d="M36 299C131 400 261 443 415 248C359 430 130 464 36 299Z" fill="#9165ff" opacity=".72" filter="url(#j-soft)"/>
          <path d="M31 127C144 26 221 269 358 207C230 249 159 39 31 127Z" fill="url(#j-flare)"/>
          {Array.from({ length: 24 }, (_, i) => (
            <path key={i} d={`M20 ${265+i*2.8}C${137-i*2} ${482-i*1.8} 270 ${342+i*4.4} 358 ${258+i*2}Q423 ${190+i*2} 450 ${216+i*3}`} stroke="white" strokeOpacity={.42-i*.013} strokeWidth=".9"/>
          ))}
          <circle cx="240" cy="240" r="197" fill="url(#j-edge)"/>
          <ellipse cx="194" cy="111" rx="114" ry="43" transform="rotate(-21 194 111)" fill="url(#j-flare)" opacity=".72"/>
          <path d="M73 155C133 34 292 14 376 114C282 33 149 53 73 155Z" fill="url(#j-flare)"/>
          <path d="M427 203Q430 317 338 395Q453 332 427 203Z" fill="#fff" opacity=".5"/>
        </g>
        <g fill="white" className="j-wave">
          {bars.map((height, index) => (
            <rect key={index} x={117 + index * 10} y={240 - height / 2} width="6" height={height} rx="3" style={{ animationDelay: -(index % 7) * .121 + 's' }}/>
          ))}
        </g>
      </svg>
    </div>
  );
}
