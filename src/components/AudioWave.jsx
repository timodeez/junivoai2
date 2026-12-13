import React from 'react';

const AudioWave = ({ active, speaking, className = '' }) => (
  <div className={`flex items-end justify-center gap-[3px] h-10 ${className}`}>
    {Array.from({ length: 28 }).map((_, i) => (
      <div
        key={i}
        className={`w-[3px] rounded-full transition-colors duration-300 ${
          active
            ? speaking
              ? 'bg-gradient-to-t from-blue-600 to-teal-400'
              : 'bg-gradient-to-t from-blue-400 to-blue-300'
            : 'bg-slate-200'
        }`}
        style={{
          animation: active
            ? speaking
              ? `waveActive 0.8s ease-in-out infinite`
              : `waveIdle 1.8s ease-in-out infinite`
            : 'none',
          animationDelay: `${i * 0.05}s`,
          height: active ? '100%' : '20%',
          transformOrigin: 'bottom',
        }}
      />
    ))}
    <style>{`
      @keyframes waveActive {
        0%, 100% { transform: scaleY(0.25); }
        50% { transform: scaleY(1); }
      }
      @keyframes waveIdle {
        0%, 100% { transform: scaleY(0.15); }
        50% { transform: scaleY(0.4); }
      }
    `}</style>
  </div>
);

export default AudioWave;
