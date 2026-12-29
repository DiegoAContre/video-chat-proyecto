CREATE TABLE IF NOT EXISTS careers (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_careers_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

CREATE TABLE IF NOT EXISTS defenders (
  id INT NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  id_card VARCHAR(30) NOT NULL,
  email VARCHAR(120) NOT NULL,
  career_id INT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_defenders_email (email),
  KEY idx_defenders_career (career_id),
  CONSTRAINT fk_defenders_career FOREIGN KEY (career_id) REFERENCES careers (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

CREATE TABLE IF NOT EXISTS judges (
  id INT NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_judges_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

CREATE TABLE IF NOT EXISTS theses (
  id INT NOT NULL AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  code VARCHAR(24) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_theses_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

CREATE TABLE IF NOT EXISTS thesis_defenders (
  thesis_id INT NOT NULL,
  defender_id INT NOT NULL,
  role ENUM('primary', 'secondary') NOT NULL,
  PRIMARY KEY (thesis_id, defender_id),
  UNIQUE KEY uq_thesis_defender_role (thesis_id, role),
  KEY idx_thesis_defenders_defender (defender_id),
  CONSTRAINT fk_thesis_defenders_thesis FOREIGN KEY (thesis_id) REFERENCES theses (id) ON DELETE CASCADE,
  CONSTRAINT fk_thesis_defenders_defender FOREIGN KEY (defender_id) REFERENCES defenders (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;

CREATE TABLE IF NOT EXISTS thesis_judges (
  thesis_id INT NOT NULL,
  judge_id INT NOT NULL,
  role ENUM('tutor', 'president', 'member') NOT NULL,
  PRIMARY KEY (thesis_id, judge_id),
  UNIQUE KEY uq_thesis_judge_role (thesis_id, role),
  KEY idx_thesis_judges_judge (judge_id),
  CONSTRAINT fk_thesis_judges_thesis FOREIGN KEY (thesis_id) REFERENCES theses (id) ON DELETE CASCADE,
  CONSTRAINT fk_thesis_judges_judge FOREIGN KEY (judge_id) REFERENCES judges (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_spanish_ci;
