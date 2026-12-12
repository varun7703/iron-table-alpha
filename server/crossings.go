package main

import "fmt"

type BuildPlan struct {
	Unit string `json:"unit"`
	Geo  int    `json:"geo"`
	From int    `json:"from"`
	To   int    `json:"to"`
}

type Crossing struct {
	Geo        int    `json:"geo"`
	From       int    `json:"from"`
	To         int    `json:"to"`
	Kind       string `json:"kind"`
	ReadyRound int    `json:"readyRound"`
	Unit       string `json:"-"`
	Owner      string `json:"-"`
}

func (g *Game) land(id int) bool {
	return id >= 0 && id < len(g.Territories) && g.Territories[id].Terrain == ""
}
func (g *Game) crossingExists(geo, from, to int) bool {
	for _, c := range g.Crossings {
		if c.Geo == geo && ((c.From == from && c.To == to) || (c.From == to && c.To == from)) {
			return true
		}
	}
	return false
}
func (g *Game) movementNeighbors(id int) []int {
	out := []int{}
	if !g.land(id) {
		return out
	}
	add := func(n int) {
		if !g.land(n) {
			return
		}
		for _, existing := range out {
			if existing == n {
				return
			}
		}
		out = append(out, n)
	}
	for _, n := range g.Territories[id].Neighbors {
		add(n)
	}
	for _, c := range g.Crossings {
		if c.ReadyRound > g.Round {
			continue
		}
		if c.From == id {
			add(c.To)
		} else if c.To == id {
			add(c.From)
		}
	}
	return out
}
func (g *Game) canMove(from, to int) bool {
	for _, n := range g.movementNeighbors(from) {
		if n == to {
			return true
		}
	}
	return false
}
func (g *Game) busyEngineer(id string) bool {
	for _, c := range g.Crossings {
		if c.ReadyRound > g.Round && c.Unit == id {
			return true
		}
	}
	return false
}

func (g *Game) planCrossing(owner string, command Command) error {
	u := g.unit(command.Unit)
	if g.Phase != "plan" || u == nil || u.Owner != owner || u.Type != "engineer" || u.Count <= 0 {
		return fmt.Errorf("Choose your engineers during Plan")
	}
	if !g.land(u.Territory) || g.Territories[u.Territory].Owner != owner {
		return fmt.Errorf("Engineers must build from your territory")
	}
	if command.Geo < 0 || command.Geo >= len(g.Territories) || g.Territories[command.Geo].Terrain == "" || !g.adjacent(u.Territory, command.Geo) {
		return fmt.Errorf("Choose an adjacent water or mountain tile")
	}
	if !g.land(command.Target) || command.Target == u.Territory || !g.adjacent(command.Geo, command.Target) {
		return fmt.Errorf("Choose another territory bordering that geographical tile")
	}
	if g.crossingExists(command.Geo, u.Territory, command.Target) {
		return fmt.Errorf("That crossing is already built or under construction")
	}
	if g.BuildPlans == nil {
		g.BuildPlans = map[string]BuildPlan{}
	}
	g.BuildPlans[u.ID] = BuildPlan{u.ID, command.Geo, u.Territory, command.Target}
	g.Orders[u.ID] = Order{u.ID, "build", command.Geo}
	return nil
}

// Work is resolved after the round's combat. Builders must still be alive in
// their original friendly territory, and routes cannot carry traffic this round.
func (g *Game) resolveCrossingWork() {
	for _, u := range g.Units {
		p, ok := g.BuildPlans[u.ID]
		if !ok || g.Orders[u.ID].Kind != "build" {
			continue
		}
		if u.Count <= 0 || u.Territory != p.From || g.Territories[p.From].Owner != u.Owner {
			continue
		}
		if g.crossingExists(p.Geo, p.From, p.To) {
			continue
		}
		kind := "bridge"
		if g.Territories[p.Geo].Terrain == "mountain" {
			kind = "tunnel"
		}
		g.Crossings = append(g.Crossings, Crossing{Geo: p.Geo, From: p.From, To: p.To, Kind: kind, ReadyRound: g.Round + 1, Unit: u.ID, Owner: u.Owner})
		g.Events = append(g.Events, Event{fmt.Sprintf("Engineers construct %s: %s ↔ %s · opens in round %d", kind, g.Territories[p.From].Name, g.Territories[p.To].Name, g.Round+1), p.From, p.To, "construction"})
	}
	g.BuildPlans = map[string]BuildPlan{}
}

func (g *Game) finishCrossings(nextRound int) {
	keep := []Crossing{}
	for _, c := range g.Crossings {
		if c.ReadyRound > g.Round && c.ReadyRound <= nextRound {
			u := g.unit(c.Unit)
			if u == nil || u.Count <= 0 || u.Owner != c.Owner || u.Territory != c.From || g.Territories[c.From].Owner != c.Owner {
				continue
			}
		}
		keep = append(keep, c)
	}
	g.Crossings = keep
}

// Bots use the same public construction command and movement rules as humans.
func (g *Game) engineerOptions(u *Unit) []BuildPlan {
	out := []BuildPlan{}
	if !g.land(u.Territory) || g.Territories[u.Territory].Owner != u.Owner {
		return out
	}
	for _, geo := range g.Territories[u.Territory].Neighbors {
		if g.Territories[geo].Terrain == "" {
			continue
		}
		for _, to := range g.Territories[geo].Neighbors {
			if to != u.Territory && g.land(to) && !g.crossingExists(geo, u.Territory, to) && !g.canMove(u.Territory, to) {
				out = append(out, BuildPlan{u.ID, geo, u.Territory, to})
			}
		}
	}
	return out
}

func (g *Game) botEngineering(p *Player, gather bool) {
	if gather {
		for _, u := range g.Units {
			if u.Owner == p.ID && u.Type == "engineer" && u.Count > 0 {
				return
			}
		}
		for _, t := range g.Territories {
			if t.Owner != p.ID || g.sectorStackCount(t.ID) >= maxStacksPerSector {
				continue
			}
			candidate := &Unit{Owner: p.ID, Territory: t.ID}
			if len(g.engineerOptions(candidate)) > 0 && p.Resources.Food >= 2 && p.Resources.Currency >= 12 {
				if spend(p, cost("engineer", 1)) {
					g.Units = append(g.Units, &Unit{uid(), p.ID, "engineer", t.ID, 1, 100, 1, false})
				}
				return
			}
		}
		return
	}
	for _, u := range g.Units {
		if u.Owner != p.ID || u.Type != "engineer" || u.Count <= 0 {
			continue
		}
		options := g.engineerOptions(u)
		if len(options) > 0 {
			o := options[0]
			_ = g.planCrossing(p.ID, Command{Unit: u.ID, Geo: o.Geo, Target: o.To})
		} else {
			g.Orders[u.ID] = Order{u.ID, "defend", u.Territory}
		}
	}
}
