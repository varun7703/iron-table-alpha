package main

import "fmt"

func scenarioTerritories() []Territory {
	tiles := make([]Territory, 24)
	for i := range tiles {
		ns := []int{}
		if i%6 > 0 {
			ns = append(ns, i-1)
		}
		if i%6 < 5 {
			ns = append(ns, i+1)
		}
		if i >= 6 {
			ns = append(ns, i-6)
		}
		if i < 18 {
			ns = append(ns, i+6)
		}
		resource := "food"
		if (i/6+i%6)%2 == 1 {
			resource = "iron"
		}
		x, y := float64(100+i%6*110), float64(90+i/6*110)
		tiles[i] = Territory{ID: i, Name: sectorNames[i], Resource: resource, Yield: 9, Humans: 3, Currency: 8, Neighbors: ns, X: x + 50, Y: y + 50, Points: fmt.Sprintf("%g,%g %g,%g %g,%g %g,%g", x, y, x+100, y, x+100, y+100, x, y+100)}
	}
	return tiles
}
func scenarioGame(code string) *Game {
	return &Game{Code: code, Phase: "lobby", Orders: map[string]Order{}, BuildPlans: map[string]BuildPlan{}, Crossings: []Crossing{}, Events: []Event{}, Units: []*Unit{}, Territories: scenarioTerritories()}
}
