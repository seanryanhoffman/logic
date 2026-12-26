-- A small library that a few friends share. The books and authors are real; the friends, the loans and
-- the page counts are made up.
CREATE TABLE author (id INTEGER PRIMARY KEY, name TEXT, born INTEGER, country TEXT);
CREATE TABLE book (id INTEGER PRIMARY KEY, title TEXT, author INTEGER REFERENCES author, year INTEGER, pages INTEGER);
CREATE TABLE person (id INTEGER PRIMARY KEY, name TEXT, town TEXT, joined INTEGER);
CREATE TABLE loan (id INTEGER PRIMARY KEY, book INTEGER REFERENCES book, person INTEGER REFERENCES person, taken TEXT, back TEXT);
INSERT INTO author VALUES
  (1, 'Jane Austen', 1775, 'England'),
  (2, 'Mary Shelley', 1797, 'England'),
  (3, 'Lewis Carroll', 1832, 'England'),
  (4, 'Leo Tolstoy', 1828, 'Russia'),
  (5, 'H. G. Wells', 1866, 'England'),
  (6, 'Astrid Lindgren', 1907, 'Sweden'),
  (7, 'Ursula K. Le Guin', 1929, 'USA'),
  (8, 'Umberto Eco', 1932, 'Italy'),
  (9, 'Homer', NULL, 'Greece'),
  (10, 'Selma Lagerlöf', 1858, 'Sweden');
INSERT INTO book VALUES
  (1, 'Pride and Prejudice', 1, 1813, 432),
  (2, 'Emma', 1, 1815, 474),
  (3, 'Frankenstein', 2, 1818, 280),
  (4, 'Alice''s Adventures in Wonderland', 3, 1865, 192),
  (5, 'War and Peace', 4, 1869, 1225),
  (6, 'The Time Machine', 5, 1895, 118),
  (7, 'The War of the Worlds', 5, 1898, 192),
  (8, 'Pippi Longstocking', 6, 1945, 160),
  (9, 'A Wizard of Earthsea', 7, 1968, 205),
  (10, 'The Dispossessed', 7, 1974, 387),
  (11, 'The Name of the Rose', 8, 1980, 536),
  (12, 'The Odyssey', 9, NULL, 416);
INSERT INTO person VALUES
  (1, 'Ann', 'York', 2021),
  (2, 'Ben', 'Leeds', 2021),
  (3, 'Cleo', 'York', 2022),
  (4, 'Dan', 'Bath', 2023),
  (5, 'Eva', 'Leeds', 2024),
  (6, 'Finn', NULL, 2024);
INSERT INTO loan VALUES
  (1, 6, 1, '2026-01-05', '2026-01-12'),
  (2, 7, 1, '2026-01-12', '2026-02-02'),
  (3, 1, 2, '2026-01-20', '2026-02-10'),
  (4, 9, 3, '2026-02-01', '2026-02-14'),
  (5, 6, 3, '2026-02-14', '2026-02-20'),
  (6, 9, 1, '2026-02-15', '2026-03-01'),
  (7, 10, 3, '2026-02-20', '2026-03-22'),
  (8, 3, 4, '2026-03-03', '2026-03-10'),
  (9, 9, 1, '2026-03-05', '2026-03-09'),
  (10, 8, 6, '2026-03-11', '2026-03-13'),
  (11, 11, 2, '2026-03-15', NULL),
  (12, 1, 4, '2026-03-20', NULL),
  (13, 7, 3, '2026-03-25', '2026-04-04'),
  (14, 12, 1, '2026-04-01', NULL);
