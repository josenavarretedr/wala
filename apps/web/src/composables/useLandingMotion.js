import { onMounted, onUnmounted } from 'vue';

/**
 * Coreografía GSAP + ScrollTrigger aislada a vistas de Landing/Marketing.
 * Se carga dinámicamente para mantener 0 KB de GSAP en la app operativa.
 */
export function useLandingMotion(rootRef) {
  let mm = null;
  let gsapInstance = null;
  let destroyed = false;

  const animateNumbersIn = (container) => {
    if (!container) return;
    const els = container.querySelectorAll('[data-count-target]');
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    els.forEach((el) => {
      const target = parseFloat(el.getAttribute('data-count-target') || '0');
      const prefix = el.getAttribute('data-count-prefix') || '';
      const suffix = el.getAttribute('data-count-suffix') || '';
      const decimals = parseInt(el.getAttribute('data-count-decimals') || '0', 10);

      if (reduced || !gsapInstance) {
        el.textContent = `${prefix}${target.toFixed(decimals)}${suffix}`;
        return;
      }

      const proxy = { val: 0 };
      gsapInstance.to(proxy, {
        val: target,
        duration: 0.55,
        ease: 'power3.out',
        onUpdate: () => {
          el.textContent = `${prefix}${proxy.val.toFixed(decimals)}${suffix}`;
        },
      });
    });
  };

  onMounted(async () => {
    if (!rootRef?.value) return;

    const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
      import('gsap'),
      import('gsap/ScrollTrigger'),
    ]);

    if (destroyed) return;
    gsap.registerPlugin(ScrollTrigger);
    gsapInstance = gsap;

    const root = rootRef.value;

    const prepDraw = (path) => {
      const len = typeof path.getTotalLength === 'function' ? path.getTotalLength() : 260;
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
      return len;
    };

    mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // 1. Subrayados inmediatos en Hero (sin ocultar el H1 para proteger LCP)
      const imm1 = root.querySelectorAll('[data-motion-draw="immediate-1"]');
      const imm2 = root.querySelectorAll('[data-motion-draw="immediate-2"]');
      imm1.forEach((p) => {
        prepDraw(p);
        gsap.to(p, { strokeDashoffset: 0, duration: 0.38, delay: 0.15, ease: 'power3.out' });
      });
      imm2.forEach((p) => {
        prepDraw(p);
        gsap.to(p, { strokeDashoffset: 0, duration: 0.34, delay: 0.27, ease: 'power3.out' });
      });

      // 2. Subrayados disparados por scroll (ej. CTA)
      const scroll1 = root.querySelectorAll('[data-motion-draw="scroll-1"]');
      const scroll2 = root.querySelectorAll('[data-motion-draw="scroll-2"]');
      scroll1.forEach((p) => {
        prepDraw(p);
        gsap.to(p, {
          strokeDashoffset: 0,
          duration: 0.38,
          ease: 'power3.out',
          scrollTrigger: { trigger: p.closest('section') || p, start: 'top 82%', once: true },
        });
      });
      scroll2.forEach((p) => {
        prepDraw(p);
        gsap.to(p, {
          strokeDashoffset: 0,
          duration: 0.34,
          delay: 0.12,
          ease: 'power3.out',
          scrollTrigger: { trigger: p.closest('section') || p, start: 'top 82%', once: true },
        });
      });

      // 3. Conectores SVG con ScrollTrigger individual (soporta móvil 375px y desktop)
      root.querySelectorAll('[data-connector-trigger]').forEach((connWrap) => {
        const paths = connWrap.querySelectorAll('[data-connector-path]');
        paths.forEach((p, idx) => {
          prepDraw(p);
          gsap.to(p, {
            strokeDashoffset: 0,
            duration: 0.36,
            delay: idx * 0.12,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: connWrap,
              start: 'top 88%',
              once: true,
            },
          });
        });
      });

      // 4. Barrido de resaltador #FBECC8
      root.querySelectorAll('[data-motion-highlight]').forEach((bg) => {
        gsap.fromTo(
          bg,
          { clipPath: 'inset(0 100% 0 0)' },
          {
            clipPath: 'inset(0 0% 0 0)',
            duration: 0.42,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: bg.parentElement || bg,
              start: 'top 86%',
              once: true,
            },
          }
        );
      });

      // 5. Entradas editoriales secas (0.35s power3.out, y: 18 -> 0, stagger 0.07s)
      const groups = new Set();
      root.querySelectorAll('[data-motion-group]').forEach((el) => {
        const name = el.getAttribute('data-motion-group');
        if (name) groups.add(name);
      });

      groups.forEach((groupName) => {
        const items = root.querySelectorAll(`[data-motion-group="${groupName}"]`);
        if (!items.length) return;
        gsap.from(items, {
          y: 18,
          opacity: 0,
          duration: 0.35,
          stagger: 0.07,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: items[0],
            start: 'top 85%',
            once: true,
          },
        });
      });

      // 6. CountUp inicial en cifras visibles de Hero
      const heroSection = root.querySelector('#hero-section');
      if (heroSection) {
        animateNumbersIn(heroSection);
      }
    }, root);

    mm.add('(prefers-reduced-motion: reduce)', () => {
      root.querySelectorAll('[data-motion-highlight]').forEach((bg) => {
        gsap.set(bg, { clipPath: 'inset(0 0% 0 0)' });
      });
      const heroSection = root.querySelector('#hero-section');
      if (heroSection) {
        animateNumbersIn(heroSection);
      }
    });
  });

  onUnmounted(() => {
    destroyed = true;
    mm?.revert();
    mm = null;
    gsapInstance = null;
  });

  return { animateNumbersIn };
}
