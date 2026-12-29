import type { RoomInfo } from '../../shared/types';

export function capitalizeWords(sentence: string): string {
  return sentence
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function fullName(firstName: string, lastName: string): string {
  return `${capitalizeWords(firstName)} ${capitalizeWords(lastName)}`;
}

export function buildOpeningSpeech(room: RoomInfo): string {
  const students = room.defenders
    .map(({ defender }) => fullName(defender.firstName, defender.lastName))
    .join(' y ');
  return `Bienvenidos a la defensa de la tesis ${room.title} presentado por @l/l@s estudiantes: ${students}; la cual consiste en: ${room.description}`;
}

export function buildVerdictSpeech(room: RoomInfo): string {
  const judges = room.judges
    .map(({ role, judge }) => {
      const label =
        role === 'tutor'
          ? 'Tutor'
          : role === 'president'
            ? 'Presidente del Jurado'
            : 'Jurado Principal';
      return `Prof. ${fullName(judge.firstName, judge.lastName)} ${label}`;
    })
    .join(', ');
  return room.defenders
    .map(({ defender }) => {
      return `Nosotros, ${judges}, designados como miembros del Jurado Examinador del Trabajo de Grado titulado: ${room.title} que presenta el bachiller: ${fullName(defender.firstName, defender.lastName)}, portador de la C.I: Nº: ${defender.idCard}, nos hemos reunido para revisar dicho trabajo y después de la presentación, defensa e interrogatorio correspondiente lo hemos calificado con: Nota en letra (nota en número) puntos, de acuerdo con las normas vigentes dictadas por el Consejo Universitario de la Universidad Valle del Momboy, referente a la evaluación de los Trabajos de Grado para optar al título de ${defender.careerName}`;
    })
    .join('\n\n');
}
