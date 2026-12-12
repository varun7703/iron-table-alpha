package main

import "testing"

// Three land territories border one obstacle; only the chosen pair is opened.
func crossingFixture(terrain string) (*Game, *Player, *Player, *Unit) {
	g := scenarioGame("CROSS")
	a, b := g.addPlayer("Builder", false), g.addPlayer("Rival", false)
	g.Territories = []Territory{
		{ID: 0, Name: "Origin", Owner: a.ID, Neighbors: []int{1}},
		{ID: 1, Name: "Obstacle", Terrain: terrain, Neighbors: []int{0, 2, 3}},
		{ID: 2, Name: "Destination", Owner: b.ID, Neighbors: []int{1}},
		{ID: 3, Name: "Other shore", Owner: b.ID, Neighbors: []int{1}},
	}
	g.Round = 3
	g.setPhase("plan", 90)
	u := &Unit{"builder", a.ID, "engineer", 0, 2, 100, 1, false}
	g.Units = []*Unit{u}
	return g, a, b, u
}

func TestCrossingsPublicTimingAndScope(t *testing.T) {
	for _, terrain := range []string{"water", "mountain"} {
		t.Run(terrain, func(t *testing.T) {
			g, a, b, engineer := crossingFixture(terrain)
			if err := g.command(a.ID, Command{Action: "buildCrossing", Unit: engineer.ID, Geo: 1, Target: 2}); err != nil {
				t.Fatal(err)
			}
			if len(g.view(b.ID)["buildPlans"].([]BuildPlan)) != 0 {
				t.Fatal("Private construction plan leaked")
			}
			if len(g.view(a.ID)["buildPlans"].([]BuildPlan)) != 1 {
				t.Fatal("Builder cannot see own plan")
			}
			g.advance()
			want := "bridge"
			if terrain == "mountain" {
				want = "tunnel"
			}
			if len(g.Crossings) != 1 || g.Crossings[0].Kind != want || g.Crossings[0].ReadyRound != 4 || g.canMove(0, 2) {
				t.Fatalf("Wrong construction or timing: %+v", g.Crossings)
			}
			g.advance() // Gather has no deadline; crossing is still pending.
			if g.Phase != "gather" || g.Deadline != 0 || g.canMove(2, 0) {
				t.Fatal("Construction opened before the next round")
			}
			if err := g.command(a.ID, Command{Action: "split", Unit: engineer.ID, Count: 1}); err == nil {
				t.Fatal("Working engineer was split")
			}
			if err := g.command(a.ID, Command{Action: "feed", Unit: engineer.ID, Ration: 1}); err != nil {
				t.Fatal(err)
			}
			g.advance()
			if g.Round != 4 || !g.canMove(0, 2) || !g.canMove(2, 0) || g.canMove(0, 3) || g.canMove(0, 1) {
				t.Fatal("Crossing did not connect only its chosen land pair in both directions")
			}
			if g.visibleSectors(a.ID)[2] {
				t.Fatal("Crossing extended scouting range")
			}
			artillery := &Unit{"rival-gun", b.ID, "artillery", 2, 1, 100, 1, false}
			g.Units = append(g.Units, artillery)
			if err := g.command(b.ID, Command{Action: "order", Unit: artillery.ID, Kind: "bombard", Target: 0}); err == nil {
				t.Fatal("Crossing extended artillery range")
			}
			if err := g.command(b.ID, Command{Action: "order", Unit: artillery.ID, Kind: "move", Target: 0}); err != nil {
				t.Fatal("Rival cannot use public crossing:", err)
			}
			g.resolve()
			if artillery.Territory != 0 || g.Territories[1].Owner != "" {
				t.Fatal("Crossing did not resolve directly into destination combat")
			}
			if len(g.view(b.ID)["crossings"].([]Crossing)) != 1 {
				t.Fatal("Public route not transmitted")
			}
			if err := g.leave(a.ID); err != nil {
				t.Fatal(err)
			}
			if !g.canMove(0, 2) {
				t.Fatal("Completed crossing disappeared when builder left")
			}
		})
	}
}

func TestCrossingConstructionInterrupted(t *testing.T) {
	for _, stage := range []string{"dead-before-combat-end", "origin-captured", "removed-during-gather"} {
		t.Run(stage, func(t *testing.T) {
			g, a, b, u := crossingFixture("water")
			if err := g.planCrossing(a.ID, Command{Unit: u.ID, Geo: 1, Target: 2}); err != nil {
				t.Fatal(err)
			}
			switch stage {
			case "dead-before-combat-end":
				u.Count = 0
			case "origin-captured":
				g.Territories[0].Owner = b.ID
			}
			g.resolveCrossingWork()
			if stage == "removed-during-gather" {
				g.remove(u.ID)
			}
			g.finishCrossings(4)
			if len(g.Crossings) != 0 {
				t.Fatal("Interrupted crossing completed")
			}
		})
	}
}

func TestGeoTilesAndEngineersCannotCapture(t *testing.T) {
	g, a, _, u := crossingFixture("water")
	if attack(u, "tank", true) != 0 || attack(u, "infantry", false) != 0 {
		t.Fatal("Engineers have attack strength")
	}
	if err := g.command(a.ID, Command{Action: "order", Unit: u.ID, Kind: "move", Target: 1}); err == nil {
		t.Fatal("Unit entered geography")
	}
	g.setPhase("draft", 25)
	if err := g.command(g.draftPlayer().ID, Command{Action: "claim", Target: 1}); err == nil {
		t.Fatal("Geography claimed")
	}
	g.setPhase("gather", 0)
	if err := g.command(a.ID, Command{Action: "recruit", Type: "engineer", Count: 1, Target: 1}); err == nil {
		t.Fatal("Recruited on geography")
	}
	before := a.Resources
	if err := g.command(a.ID, Command{Action: "recruit", Type: "engineer", Count: 1, Target: 0}); err != nil {
		t.Fatal(err)
	}
	if a.Resources.Humans != before.Humans-2 || a.Resources.Currency != before.Currency-2 || a.Resources.Iron != before.Iron {
		t.Fatal("Wrong engineer cost")
	}
	g.setPhase("plan", 90)
	g.Territories[2].Owner = ""
	g.Crossings = []Crossing{{Geo: 1, From: 0, To: 2, ReadyRound: g.Round}}
	g.Units = []*Unit{u}
	if err := g.command(a.ID, Command{Action: "order", Unit: u.ID, Kind: "move", Target: 2}); err != nil {
		t.Fatal(err)
	}
	g.resolve()
	if g.Territories[2].Owner != "" || u.Territory != 0 {
		t.Fatal("Engineer captured territory alone")
	}
	for i := range g.Territories {
		if g.land(i) {
			g.Territories[i].Owner = a.ID
		}
	}
	if !g.singleOwner() {
		t.Fatal("Unowned geography blocked territorial victory")
	}
}

func TestCrossingValidationAndCancellation(t *testing.T) {
	g, a, b, u := crossingFixture("mountain")
	for _, command := range []Command{{Unit: u.ID, Geo: 0, Target: 2}, {Unit: u.ID, Geo: 1, Target: 0}, {Unit: u.ID, Geo: 1, Target: 1}, {Unit: u.ID, Geo: 99, Target: 2}} {
		if g.planCrossing(a.ID, command) == nil {
			t.Fatal("Invalid crossing accepted", command)
		}
	}
	if g.planCrossing(b.ID, Command{Unit: u.ID, Geo: 1, Target: 2}) == nil {
		t.Fatal("Rival gave builder an order")
	}
	if err := g.command(a.ID, Command{Action: "buildCrossing", Unit: u.ID, Geo: 1, Target: 2}); err != nil {
		t.Fatal(err)
	}
	if err := g.command(a.ID, Command{Action: "cancel", Unit: u.ID}); err != nil {
		t.Fatal(err)
	}
	g.resolve()
	if len(g.Crossings) != 0 {
		t.Fatal("Cancelled crossing built")
	}
}
