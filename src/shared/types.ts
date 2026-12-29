export type Role = 'student' | 'judge' | 'guest' | 'share';
export type RoomRole = Exclude<Role, 'share'>;

export type DefenderRole = 'primary' | 'secondary';
export type JudgeRole = 'tutor' | 'president' | 'member';

export interface Career {
  id: number;
  name: string;
}

export interface Defender {
  id: number;
  firstName: string;
  lastName: string;
  idCard: string;
  email: string;
  careerId: number;
  careerName: string;
}

export interface Judge {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
}

export interface ThesisDefender {
  role: DefenderRole;
  defender: Defender;
}

export interface ThesisJudge {
  role: JudgeRole;
  judge: Judge;
}

export interface RoomSummary {
  id: number;
  code: string;
  title: string;
  description: string;
}

export interface RoomInfo extends RoomSummary {
  defenders: ThesisDefender[];
  judges: ThesisJudge[];
}

export interface Participant {
  id: string;
  username: string;
  role: Role;
}

export interface Session {
  token: string;
  participant: Participant;
  room: RoomSummary;
}
