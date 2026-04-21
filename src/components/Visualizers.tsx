import React, { useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';

export type VisualizerType = 'neon' | 'liquid' | 'matrix' | 'radar' | 'origami' | 'confetti' | 'none';

interface Props {
  type: VisualizerType;
  isActive: boolean;
  onComplete: () => void;
}

export default function WowVisualizations({ type, isActive, onComplete }: Props) {
  useEffect(() => {
    if (!isActive) return;

    if (type === 'confetti') {
      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        colors: ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b']
      });
      const timer = setTimeout(onComplete, 2500);
      return () => clearTimeout(timer);
    } else {
      const timer = setTimeout(onComplete, 3000);
      return () => clearTimeout(timer);
    }
  }, [isActive, type, onComplete]);

  if (!isActive || type === 'none' || type === 'confetti') return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center overflow-hidden mix-blend-color-dodge"
      >
        {type === 'neon' && (
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1.1, opacity: [0, 1, 0.5, 1, 0], boxShadow: '0 0 100px 50px rgba(0, 255, 255, 0.4)' }}
            transition={{ duration: 2, ease: "easeInOut" }}
            className="w-full h-full border-[10px] border-cyan-400/50 rounded-xl"
          />
        )}
        
        {type === 'liquid' && (
          <motion.div
            animate={{
              borderRadius: ["20% 80% 30% 70% / 60% 30% 70% 40%", "70% 30% 80% 20% / 40% 70% 30% 60%", "20% 80% 30% 70% / 60% 30% 70% 40%"],
              scale: [1, 1.2, 1],
              rotate: [0, 90, 0]
            }}
            transition={{ duration: 3 }}
            className="w-[80%] h-[80%] bg-gradient-to-tr from-fuchsia-500/20 to-indigo-500/20 blur-3xl"
          />
        )}

        {type === 'matrix' && <MatrixRain />}

        {type === 'radar' && (
          <motion.div
            initial={{ top: '-10%' }}
            animate={{ top: '110%' }}
            transition={{ duration: 2.5, ease: 'linear' }}
            className="absolute w-full h-[5px] bg-green-400 shadow-[0_0_20px_10px_rgba(74,222,128,0.5)] z-50 left-0"
          />
        )}

        {type === 'origami' && (
          <motion.div
            initial={{ rotateX: 90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            exit={{ rotateX: -90, opacity: 0 }}
            style={{ perspective: 1000, transformOrigin: 'top' }}
            transition={{ duration: 1.5, type: 'spring' }}
            className="w-full h-full bg-white/10 backdrop-blur-sm"
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*()';
    const fontSize = 14;
    const columns = canvas.width / fontSize;
    const drops = Array.from({ length: columns }).map(() => 1);

    const draw = () => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F0';
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    };

    const interval = setInterval(draw, 33);
    return () => clearInterval(interval);
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-60" />;
}
