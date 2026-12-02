import React from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type HTMLMotionProps, type Variants } from 'motion/react';

/** Shared motion tokens. Short, calm, transform/opacity only (colors and theme are untouched). */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const SPRING_SNAPPY = { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 } as const;
export const SPRING_SOFT = { type: 'spring', stiffness: 260, damping: 28 } as const;

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE_OUT } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.16, ease: 'easeIn' } },
};

export const staggerParent = (stagger = 0.06, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});

export const riseItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT } },
};

/** Container that staggers its <StaggerItem> children in when mounted. */
export const Stagger: React.FC<HTMLMotionProps<'div'> & { gap?: number; delay?: number }> = ({
  gap = 0.06,
  delay = 0,
  children,
  ...rest
}) => (
  <motion.div variants={staggerParent(gap, delay)} initial="hidden" animate="show" {...rest}>
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<HTMLMotionProps<'div'>> = ({ children, ...rest }) => (
  <motion.div variants={riseItem} {...rest}>
    {children}
  </motion.div>
);

/** Fades and lifts its content once when scrolled into view. */
export const Reveal: React.FC<HTMLMotionProps<'div'> & { delay?: number }> = ({ delay = 0, children, ...rest }) => (
  <motion.div
    initial={{ opacity: 0, y: 18 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-60px' }}
    transition={{ duration: 0.45, ease: EASE_OUT, delay }}
    {...rest}
  >
    {children}
  </motion.div>
);

/** Spread on a button/link motion element for a tactile hover + press. */
export const tactile = {
  whileHover: { y: -1 },
  whileTap: { scale: 0.97 },
  transition: SPRING_SNAPPY,
} as const;

/** Counts up to `value` (free APIs: useMotionValue + animate). Re-animates when the value changes. */
export const CountUp: React.FC<{ value: number; suffix?: string; className?: string }> = ({ value, suffix = '', className }) => {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => `${Math.round(v)}${suffix}`);
  React.useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.9, ease: EASE_OUT });
    return () => controls.stop();
  }, [value, reduce, mv]);
  return <motion.span className={className}>{text}</motion.span>;
};
