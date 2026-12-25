import type { Rng } from './rng';
import type { ObstacleType } from './types';

interface CrashCopy {
  readonly headline: string;
  readonly message: string;
}

const CRASH_MESSAGES: Record<ObstacleType, readonly CrashCopy[]> = {
  gerobak_bakso: [
    {
      headline: 'Kuah Tumpah Sekampung!',
      message: 'Nabrak gerobak bakso Mas Joko. Anjing kenyang duluan, helm proyek penyok.',
    },
    {
      headline: 'Bakso Urat Berterbangan!',
      message: 'Mas Joko langsung ngejar bawa gayung. Untung pentolnya gak kena mata.',
    },
    {
      headline: 'Rem Blong di Depan Warung!',
      message: 'Mangkuk mie ayam melayang, tagihan nambah dua juta perak.',
    },
  ],
  kardus: [
    {
      headline: 'Paket COD Ringsek!',
      message: 'Kardus kiriman emak ditabrak penuh gaya. Kurir langsung mundur teratur.',
    },
    {
      headline: 'Kardus Bekas Indomie!',
      message: 'Kelihatan enteng ternyata isinya bata merah. Terpental estetik!',
    },
  ],
  pot_tanaman: [
    {
      headline: 'Auto Dicoret Dari KK!',
      message: 'Pot lidah mertua kesayangan emak pecah berkeping-keping di tengah gang.',
    },
    {
      headline: 'Tanaman Tetangga Gugur!',
      message: 'Pecahan pot bikin heboh ibu-ibu arisan. Saatnya pura-pura pindah komplek.',
    },
  ],
  polisi_tidur: [
    {
      headline: 'Polisi Tidur Menang Telak!',
      message: 'Tingginya kayak tanggul waduk. Helm kuning nyaris masuk orbit.',
    },
    {
      headline: 'Suspensi Anjing Jebol!',
      message: 'Polisi tidur komplek ternyata nggak tidur, langsung bikin jungkir balik.',
    },
  ],
  tali_jemuran: [
    {
      headline: 'Helm Nyangkut Kolor!',
      message: 'Lupa nunduk di tali jemuran Bu RT. Muka ketutup handuk basah.',
    },
    {
      headline: 'Terjerat Sarung Bapak!',
      message: 'Tali jemuran lebih kuat daripada niat diet. Keseimbangan langsung bubar.',
    },
  ],
};

const COMBO_CALLOUTS: Record<number, string> = {
  3: 'MANTAP!',
  5: 'GACOR KANG!',
  8: 'NGEBUT PARAH!',
  10: 'RAJA GANG!',
  12: 'DEWA PENTOL!',
};

export function pickCrashCopy(obstacleType: ObstacleType | null, rng: Rng): CrashCopy {
  if (!obstacleType) {
    return {
      headline: 'Kepleset di Gang!',
      message: 'Duo komplek tumbang sebelum sampai ujung gang.',
    };
  }
  const pool = CRASH_MESSAGES[obstacleType];
  return rng.pick(pool);
}

export function getComboCallout(combo: number): string | null {
  return COMBO_CALLOUTS[combo] ?? null;
}
