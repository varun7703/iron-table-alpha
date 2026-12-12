package main

import (
	"fmt"
	"math"
	"reflect"
	"strings"
	"testing"
)

func parsedMapPolygon(t *testing.T, points string) []mapPoint {
	t.Helper()
	var polygon []mapPoint
	for _, p := range strings.Fields(points) {
		var x, y float64
		if _, err := fmt.Sscanf(p, "%f,%f", &x, &y); err != nil {
			t.Fatal(err)
		}
		polygon = append(polygon, mapPoint{x, y})
	}
	return polygon
}

func mapArea(p []mapPoint) float64 {
	area := 0.0
	for i, a := range p {
		b := p[(i+1)%len(p)]
		area += a.x*b.y - b.x*a.y
	}
	return area / 2
}

func pointInsideMapPolygon(p mapPoint, polygon []mapPoint) bool {
	for i, a := range polygon {
		b := polygon[(i+1)%len(polygon)]
		if (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x) < -.1 {
			return false
		}
	}
	return true
}

func TestProceduralMapGeometryAcrossSeeds(t *testing.T) {
	topologyChanged := false
	counts := map[int]bool{}
	first := makeMap(0)
	for seed := uint64(0); seed < 100; seed++ {
		tiles := makeMap(seed)
		if len(tiles) != 50 {
			t.Fatalf("seed %d: wrong territory count", seed)
		}
		names := map[string]bool{}
		food, iron, area := 0, 0, 0.0
		minLand, maxGeo := math.MaxFloat64, 0.0
		polygons := make([][]mapPoint, len(tiles))
		for i, tile := range tiles {
			if tile.ID != i || names[tile.Name] {
				t.Fatalf("seed %d: unstable IDs or duplicate names", seed)
			}
			names[tile.Name] = true
			if tile.Terrain != "" {
				if tile.Terrain != "water" && tile.Terrain != "mountain" {
					t.Fatal("Invalid terrain")
				}
				if tile.Yield != 0 || tile.Humans != 0 || tile.Currency != 0 || tile.Resource != "" {
					t.Fatal("Geography produces resources")
				}
			} else if tile.Resource == "food" {
				food++
			} else if tile.Resource == "iron" {
				iron++
			} else {
				t.Fatal("Unknown resource")
			}
			if tile.Terrain == "" && (tile.Yield < 6 || tile.Yield > 12 || tile.Humans != 3 || tile.Currency != 8) {
				t.Fatal("Changed economy rules")
			}
			p := parsedMapPolygon(t, tile.Points)
			polygons[i] = p
			if len(p) < 3 || mapArea(p) < 100 {
				t.Fatalf("seed %d: tiny/degenerate sector %d", seed, i)
			}
			area += mapArea(p)
			if tile.Terrain == "" {
				minLand = math.Min(minLand, mapArea(p))
			} else {
				maxGeo = math.Max(maxGeo, mapArea(p))
			}
			if math.IsNaN(tile.X) || math.IsNaN(tile.Y) || !pointInsideMapPolygon(mapPoint{tile.X, tile.Y}, p) {
				t.Fatal("Invalid map label anchor")
			}
			for j, a := range p {
				b, c := p[(j+1)%len(p)], p[(j+2)%len(p)]
				if a.x < 79.99 || a.x > 800.01 || a.y < 74.99 || a.y > 550.01 {
					t.Fatal("Map outside SVG bounds")
				}
				if (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x) < -.1 {
					t.Fatal("Non-convex sector")
				}
			}
			if !reflect.DeepEqual(tile.Neighbors, first[i].Neighbors) {
				topologyChanged = true
			}
		}
		if food+iron < 25 || food+iron > 30 || iron-food < 0 || iron-food > 1 || maxGeo >= minLand || !usableGeography(tiles) {
			t.Fatalf("seed %d: resource imbalance", seed)
		}
		counts[food+iron] = true
		if area < 336999 || area > 342001 {
			t.Fatalf("seed %d: unexpected continent area %f", seed, area)
		}
		// The serialized SVG borders must agree with both directions of adjacency.
		for i, tile := range tiles {
			seenNeighbors := map[int]bool{}
			for _, n := range tile.Neighbors {
				if n < 0 || n >= len(tiles) || n == i || seenNeighbors[n] {
					t.Fatal("Invalid/duplicate neighbor")
				}
				seenNeighbors[n] = true
			}
			for j := i + 1; j < len(tiles); j++ {
				shared := sharedMapBorder(polygons[i], polygons[j])
				forward, back := false, false
				for _, n := range tile.Neighbors {
					if n == j {
						forward = true
					}
				}
				for _, n := range tiles[j].Neighbors {
					if n == i {
						back = true
					}
				}
				if forward != back || forward != shared {
					t.Fatalf("seed %d: visual border disagrees with adjacency %d/%d", seed, i, j)
				}
			}
		}
		visited := map[int]bool{0: true}
		queue := []int{0}
		for len(queue) > 0 {
			i := queue[0]
			queue = queue[1:]
			for _, n := range tiles[i].Neighbors {
				if !visited[n] {
					visited[n] = true
					queue = append(queue, n)
				}
			}
		}
		if len(visited) != 50 {
			t.Fatalf("seed %d: disconnected map", seed)
		}
		// Interior sample points belong to exactly one territory (ignore edge samples).
		for x := 135.3; x < 745; x += 61.7 {
			for y := 125.7; y < 500; y += 59.3 {
				nearEdge := false
				for _, p := range polygons {
					for i, a := range p {
						b := p[(i+1)%len(p)]
						if math.Abs((b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x))/math.Hypot(b.x-a.x, b.y-a.y) < .01 {
							nearEdge = true
						}
					}
				}
				if nearEdge {
					continue
				} // SVG coordinates are rounded to .001 pixels.
				count := 0
				for _, p := range polygons {
					if pointInsideMapPolygon(mapPoint{x, y}, p) {
						count++
					}
				}
				if count != 1 {
					t.Fatalf("seed %d: overlap/gap at %.2f,%.2f (%d cells)", seed, x, y, count)
				}
			}
		}
	}
	if len(counts) != 6 {
		t.Fatalf("Territory counts did not cover 25–30: %v", counts)
	}
	if !topologyChanged {
		t.Fatal("Seeds only changed map appearance, not border networks")
	}
}

func TestMapSeedReproducibilityAndRerollPermissions(t *testing.T) {
	if !reflect.DeepEqual(makeMap(42), makeMap(42)) {
		t.Fatal("Seed is not reproducible")
	}
	if reflect.DeepEqual(makeMap(42), makeMap(43)) {
		t.Fatal("Different seeds produced same map")
	}
	// A corner touch cannot be crossed by an army.
	if sharedMapBorder([]mapPoint{{0, 0}, {10, 0}, {10, 10}}, []mapPoint{{10, 10}, {20, 10}, {20, 20}}) {
		t.Fatal("Corner contact became a neighbor")
	}
	g := newGame("RANDOM")
	host := g.addPlayer("Host", false)
	guest := g.addPlayer("Guest", false)
	seed := g.MapSeed
	original := append([]Territory(nil), g.Territories...)
	if err := g.command(guest.ID, Command{Action: "rerollMap"}); err == nil || seed != g.MapSeed {
		t.Fatal("Guest could reroll map")
	}
	if err := g.command(host.ID, Command{Action: "rerollMap"}); err != nil {
		t.Fatal(err)
	}
	if seed == g.MapSeed || reflect.DeepEqual(original, g.Territories) {
		t.Fatal("Reroll did not replace map")
	}
	if g.view(host.ID)["mapSeed"] != g.MapSeed || !reflect.DeepEqual(g.view(host.ID)["territories"], g.view(guest.ID)["territories"]) {
		t.Fatal("Commanders received different lobby maps")
	}
	seed = g.MapSeed
	original = append([]Territory(nil), g.Territories...)
	if err := g.command(host.ID, Command{Action: "start"}); err != nil {
		t.Fatal(err)
	}
	if err := g.command(host.ID, Command{Action: "rerollMap"}); err == nil {
		t.Fatal("Host rerolled active map")
	}
	if g.MapSeed != seed || !reflect.DeepEqual(original, g.Territories) {
		t.Fatal("Map changed on start")
	}
}
