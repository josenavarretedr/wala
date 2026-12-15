import respaldoMesun from '@/assets/landing/respaldo-mesun.webp';
import respaldoCampo from '@/assets/landing/respaldo-campo.webp';
import respaldoWala from '@/assets/landing/respaldo-wala.webp';
import joseAvatar from '@/assets/landing/jose-avatar.webp';
import joseOitCredencial from '@/assets/diagnostico/jose-oit-credencial.webp';
import acompanamientoSalon from '@/assets/diagnostico/acompanamiento-salon.webp';

const landingImages = import.meta.glob('@/assets/landing/*.{webp,png,jpg,jpeg}', {
  eager: true,
  import: 'default',
});

const resolveLandingAsset = (filename) => {
  const matchKey = Object.keys(landingImages).find((path) =>
    path.endsWith(`/${filename}`)
  );
  return matchKey ? landingImages[matchKey] : null;
};

export const LANDING_ASSETS = {
  respaldoMesun,
  respaldoCampo,
  respaldoWala,
  joseAvatar,
  joseOitCredencial,
  acompanamientoSalon,
  // Capturas opcionales de la app para Hero / Funcionalidades (usan fallback editorial si aún no existen)
  appCaja: resolveLandingAsset('app-caja.webp'),
  appGastos: resolveLandingAsset('app-gastos.webp'),
  appReporte: resolveLandingAsset('app-reporte.webp'),
};
