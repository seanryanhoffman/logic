"""A line that loses, doubles and delays packets (networking course, last unit)."""
import random


class Line:
    def __init__(self, seed, lose, twice, wait):
        self.dice = random.Random(seed)
        self.lose, self.twice, self.wait = lose, twice, wait
        self.on_way = []

    def put(self, packet, now):
        copies = 2 if self.dice.random() < self.twice else 1
        for _ in range(copies):
            if self.dice.random() >= self.lose:
                self.on_way.append((now + self.dice.randint(1, self.wait), packet))

    def take(self, now):
        here = [p for when, p in self.on_way if when <= now]
        self.on_way = [x for x in self.on_way if x[0] > now]
        return here


def transfer(sender, receiver, seed=1, lose=0, twice=0, wait=1):
    """Lets the two talk until the sender is done. Gives the time and how many packets it sent."""
    there, back = Line(seed, lose, twice, wait), Line(seed + 1, lose, twice, wait)
    sent = 0
    for now in range(5000):
        for packet in there.take(now):
            back.put(receiver.got(packet), now)
        for number in back.take(now):
            sender.answer(number, now)
        if sender.done():
            return now, sent
        for packet in sender.tick(now):
            there.put(packet, now)
            sent += 1
    return None, sent
