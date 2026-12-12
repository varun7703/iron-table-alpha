package main

import (
	"fmt"
	"math"
	rng "math/rand/v2"
	"strings"
)

const mapSectorCount = 24

var sectorNames = []string{"Northwatch", "Greyhaven", "Frostfield", "Highmere", "Eastguard", "Stormcape", "Westreach", "Oakridge", "Kingsfall", "Ironvale", "Redmoor", "Saltmarsh", "Lowhaven", "Greenfold", "Crossroads", "Ashford", "Blackstone", "Dawnport", "Southgate", "Wheatfield", "Emberhill", "Stonebridge", "Goldplain", "Seabrook"}

type mapPoint struct{ x, y float64 }

func (g *Game) generateMap() {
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
	cuts := [4]float64{}
	for i := range cuts {
		cuts[i] = 18 + random.Float64()*32
	}
	boundary := []mapPoint{{80 + cuts[0], 75}, {800 - cuts[1], 75}, {800, 75 + cuts[1]}, {800, 550 - cuts[2]}, {800 - cuts[2], 550}, {80 + cuts[3], 550}, {80, 550 - cuts[3]}, {80, 75 + cuts[0]}}
	sites := make([]mapPoint, mapSectorCount)
	// Stratification prevents tiny or empty cells while jitter changes which
	// diagonal neighbors share borders. A relaxation pass evens out army space.
	for i := range sites {
		sites[i] = mapPoint{140 + float64(i%6)*120 + (random.Float64()-.5)*44,
			134 + float64(i/6)*118 + (random.Float64()-.5)*44}
	}
	cells := voronoiCells(sites, boundary)
	for i := range sites {
		sites[i] = polygonCenter(cells[i])
	}
	cells = voronoiCells(sites, boundary)
	names := append([]string(nil), sectorNames...)
	random.Shuffle(len(names), func(i, j int) { names[i], names[j] = names[j], names[i] })
	resources := make([]string, mapSectorCount)
	for i := range resources {
		if i < mapSectorCount/2 {
			resources[i] = "food"
		} else {
			resources[i] = "iron"
		}
	}
	random.Shuffle(len(resources), func(i, j int) { resources[i], resources[j] = resources[j], resources[i] })
	out := make([]Territory, mapSectorCount)
	for i, polygon := range cells {
		center := polygonCenter(polygon)
		var points strings.Builder
		for _, p := range polygon {
			fmt.Fprintf(&points, "%.3f,%.3f ", p.x, p.y)
		}
		out[i] = Territory{ID: i, Name: names[i], Resource: resources[i], Yield: 6 + random.IntN(7), Humans: 3, Currency: 8,
			Neighbors: []int{}, X: center.x, Y: center.y, Points: strings.TrimSpace(points.String())}
	}
	for i := range cells {
		for j := i + 1; j < len(cells); j++ {
			if sharedMapBorder(cells[i], cells[j]) {
				out[i].Neighbors = append(out[i].Neighbors, j)
				out[j].Neighbors = append(out[j].Neighbors, i)
			}
		}
	}
	return out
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
