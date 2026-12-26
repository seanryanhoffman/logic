-- Four generations of a made-up family. NULL means the parent isn't in the table.
CREATE TABLE member (name TEXT PRIMARY KEY, born INTEGER, mother TEXT REFERENCES member, father TEXT REFERENCES member);
INSERT INTO member VALUES
  ('Rosa', 1931, NULL, NULL),
  ('Karl', 1929, NULL, NULL),
  ('Ines', 1955, 'Rosa', 'Karl'),
  ('Otto', 1958, 'Rosa', 'Karl'),
  ('Paul', 1953, NULL, NULL),
  ('Vera', 1960, NULL, NULL),
  ('Lena', 1981, 'Ines', 'Paul'),
  ('Hugo', 1984, 'Ines', 'Paul'),
  ('Mila', 1987, 'Vera', 'Otto'),
  ('Jan', 1980, NULL, NULL),
  ('Nora', 2009, 'Lena', 'Jan'),
  ('Theo', 2012, 'Lena', 'Jan'),
  ('Ida', 2015, 'Mila', NULL);
