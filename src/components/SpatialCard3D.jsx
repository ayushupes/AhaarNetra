import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

/**
 * Hardware-accelerated 3D spatial perspective wrapper.
 * Automatically flattens when reduced-motion is active.
 */
export function SpatialCard3D({ children, className = '' }) {
  const { reducedMotion } = useApp();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e) => {
    if (reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 7).toFixed(2)),
      ry: Number((x * 9).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div className="spatial-stage">
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          reducedMotion
            ? undefined
            : {
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }
        }
        className={`spatial-card-3d ${className}`}
      >
        {children}
      </div>
    </div>
  );
}
