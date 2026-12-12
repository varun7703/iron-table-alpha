package main

import (
	"fmt"
	"math"
	rng "math/rand/v2"
	"strings"
)

const mapSectorCount = 50

var sectorNames = []string{"Northwatch", "Greyhaven", "Frostfield", "Highmere", "Eastguard", "Stormcape", "Westreach", "Oakridge", "Kingsfall", "Ironvale", "Redmoor", "Saltmarsh", "Lowhaven", "Greenfold", "Crossroads", "Ashford", "Blackstone", "Dawnport", "Southgate", "Wheatfield", "Emberhill", "Stonebridge", "Goldplain", "Seabrook"}

type mapPoint struct{ x, y float64 }

func (g *Game) generateMap() {
	g.Crossings = []Crossing{}
	g.BuildPlans = map[string]BuildPlan{}
	seed := rng.Uint64()
	g.MapSeed = fmt.Sprintf("%016x", seed)
	g.Territories = makeMap(seed)
}

// makeMap builds a seeded Voronoi subdivision of a convex continent. Each pair
// of cells is separated by the perpendicular bisector of its two sites. Borders
// and movement adjacency come from the same geometry; corner contacts are not
// movement connections. The seed never depends on runtime ownership or orders.
func makeMap(seed uint64) []Territory {
	random := rng.New(rng.NewPCG(seed, seed^0x9e3779b97f4a7c15))
	boundary := []mapPoint{{110, 75}, {770, 75}, {800, 105}, {800, 520}, {770, 550}, {110, 550}, {80, 520}, {80, 105}}
	sites := make([]mapPoint, mapSectorCount)
	for i := range sites {
		sites[i] = mapPoint{116 + float64(i%10)*72 + (random.Float64()-.5)*24, 122.5 + float64(i/10)*95 + (random.Float64()-.5)*24}
	}
	cells := voronoiCells(sites, boundary)
	for i := range sites {
		sites[i] = polygonCenter(cells[i])
	}
	landCount := 25 + random.IntN(6)
	names := append(append([]string{}, sectorNames...), "Ravenhold", "Brackenmoor", "Silverford", "Windmere", "Ridgeway", "Hollowfield")
	random.Shuffle(len(names), func(i, j int) { names[i], names[j] = names[j], names[i] })
	for attempt := 0; attempt < 4096; attempt++ {
		order := random.Perm(mapSectorCount)
		terrain := make([]string, mapSectorCount)
		weights := make([]float64, mapSectorCount)
		for i, id := range order {
			if i < landCount {
				weights[id] = 1000
			} else {
				weights[id] = -1000
				if random.IntN(2) == 0 {
					terrain[id] = "water"
				} else {
					terrain[id] = "mountain"
				}
			}
		}
		// Always include both geographical types.
		terrain[order[landCount]] = "water"
		terrain[order[landCount+1]] = "mountain"
		cells = powerMapCells(sites, boundary, weights)
		out := make([]Territory, mapSectorCount)
		landIndex := 0
		valid := true
		minLand, maxGeo := math.MaxFloat64, 0.0
		for i, polygon := range cells {
			if len(polygon) < 3 {
				valid = false
				break
			}
			center := polygonCenter(polygon)
			var points strings.Builder
			for _, p := range polygon {
				fmt.Fprintf(&points, "%.3f,%.3f ", p.x, p.y)
			}
			t := Territory{ID: i, Terrain: terrain[i], Neighbors: []int{}, X: center.x, Y: center.y, Points: strings.TrimSpace(points.String())}
			area := polygonMapArea(polygon)
			if terrain[i] == "" {
				t.Name = names[landIndex]
				t.Resource = "food"
				if landIndex >= landCount/2 {
					t.Resource = "iron"
				}
				landIndex++
				t.Yield = 6 + random.IntN(7)
				t.Humans = 3
				t.Currency = 8
				minLand = math.Min(minLand, area)
			} else {
				t.Name = fmt.Sprintf("%s %d", map[string]string{"water": "Waterway", "mountain": "Mountain Pass"}[terrain[i]], i+1)
				maxGeo = math.Max(maxGeo, area)
			}
			out[i] = t
		}
		if !valid || landIndex != landCount || maxGeo >= minLand {
			continue
		}
		for i := range cells {
			for j := i + 1; j < len(cells); j++ {
				if sharedMapBorder(cells[i], cells[j]) {
					out[i].Neighbors = append(out[i].Neighbors, j)
					out[j].Neighbors = append(out[j].Neighbors, i)
				}
			}
		}
		if !usableGeography(out) {
			continue
		}
		// Shuffle food/iron positions without changing per-territory production.
		resources := []string{}
		for _, tile := range out {
			if tile.Terrain == "" {
				resources = append(resources, tile.Resource)
			}
		}
		random.Shuffle(len(resources), func(i, j int) { resources[i], resources[j] = resources[j], resources[i] })
		j := 0
		for i := range out {
			if out[i].Terrain == "" {
				out[i].Resource = resources[j]
				j++
			}
		}
		return out
	}
	// A deterministic fresh site layout is used if an unusually constrained seed
	// exhausts its terrain assignments. The original seed remains reproducible.
	return makeMap(seed + 0x9e3779b97f4a7c15)
}

func polygonMapArea(p []mapPoint) float64 {
	area := 0.0
	for i, a := range p {
		b := p[(i+1)%len(p)]
		area += a.x*b.y - b.x*a.y
	}
	return math.Abs(area) / 2
}

func usableGeography(tiles []Territory) bool {
	start := -1
	landCount := 0
	for _, tile := range tiles {
		landNeighbors := 0
		for _, n := range tile.Neighbors {
			if tiles[n].Terrain == "" {
				landNeighbors++
			}
		}
		if tile.Terrain != "" && landNeighbors < 2 {
			return false
		}
		if tile.Terrain == "" {
			if landNeighbors == 0 {
				return false
			}
			start = tile.ID
			landCount++
		}
	}
	seen := map[int]bool{start: true}
	queue := []int{start}
	for len(queue) > 0 {
		id := queue[0]
		queue = queue[1:]
		for _, n := range tiles[id].Neighbors {
			targets := []int{n}
			if tiles[n].Terrain != "" {
				targets = tiles[n].Neighbors
			}
			for _, target := range targets {
				if tiles[target].Terrain == "" && !seen[target] {
					seen[target] = true
					queue = append(queue, target)
				}
			}
		}
	}
	return len(seen) == landCount
}

func powerMapCells(sites, boundary []mapPoint, weights []float64) [][]mapPoint {
	cells := make([][]mapPoint, len(sites))
	for i, a := range sites {
		p := append([]mapPoint{}, boundary...)
		for j, b := range sites {
			if i != j {
				p = clipMapPolygon(p, b.x-a.x, b.y-a.y, (b.x*b.x+b.y*b.y-a.x*a.x-a.y*a.y+weights[i]-weights[j])/2)
			}
		}
		cells[i] = p
	}
	return cells
}

func voronoiCells(sites, boundary []mapPoint) [][]mapPoint {
	cells := make([][]mapPoint, len(sites))
	for i, a := range sites {
		polygon := append([]mapPoint(nil), boundary...)
		for j, b := range sites {
			if i == j {
				continue
			}
			// The half plane of points nearer a than b.
			polygon = clipMapPolygon(polygon, b.x-a.x, b.y-a.y, (b.x*b.x+b.y*b.y-a.x*a.x-a.y*a.y)/2)
		}
		cells[i] = polygon
	}
	return cells
}

func clipMapPolygon(polygon []mapPoint, nx, ny, limit float64) []mapPoint {
	out := []mapPoint{}
	for i, a := range polygon {
		b := polygon[(i+1)%len(polygon)]
		da, db := a.x*nx+a.y*ny-limit, b.x*nx+b.y*ny-limit
		if da <= 1e-7 {
			out = append(out, a)
		}
		if (da < 0 && db > 0) || (da > 0 && db < 0) {
			t := da / (da - db)
			out = append(out, mapPoint{a.x + t*(b.x-a.x), a.y + t*(b.y-a.y)})
		}
	}
	return out
}

func polygonCenter(polygon []mapPoint) mapPoint {
	var twiceArea, x, y float64
	for i, a := range polygon {
		b := polygon[(i+1)%len(polygon)]
		cross := a.x*b.y - b.x*a.y
		twiceArea += cross
		x += (a.x + b.x) * cross
		y += (a.y + b.y) * cross
	}
	return mapPoint{x / (3 * twiceArea), y / (3 * twiceArea)}
}

func sharedMapBorder(a, b []mapPoint) bool {
	shared := []mapPoint{}
	for _, p := range a {
		for _, q := range b {
			if math.Hypot(p.x-q.x, p.y-q.y) < .001 {
				for _, previous := range shared {
					if math.Hypot(p.x-previous.x, p.y-previous.y) > 1 {
						return true
					}
				}
				shared = append(shared, p)
				break
			}
		}
	}
	return false
}
