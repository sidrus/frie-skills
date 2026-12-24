import { isInGameProject, listAncestorFolders, type Engine } from './gate'

const RAZOR_FILE = /\.razor(\.cs|\.css)?$/
const PROJECT = /\.csproj$/i
const SOLUTION = /\.slnx?$/i
const LISTED_PROJECT = /"([^"]+\.csproj)"/gi
const HOSTED_PROJECT = /Microsoft\.NET\.Sdk\.(Web|Worker|Razor|BlazorWebAssembly)|Microsoft\.AspNetCore\.|Microsoft\.Extensions\.Hosting/

async function isHosted($: Engine, project: string): Promise<boolean> {
  return (await $.fs.exists(project)) && HOSTED_PROJECT.test(String(await $.fs.read(project)))
}

async function hasHostedProject($: Engine, projects: readonly string[]): Promise<boolean> {
  return (await Promise.all(projects.map(project => isHosted($, project)))).includes(true)
}

async function listSolutionProjects($: Engine, solution: string, folder: string): Promise<string[]> {
  const text = String(await $.fs.read(solution))
  return [...text.matchAll(LISTED_PROJECT)].map(([, path = '']) => `${folder}/${path.replaceAll('\\', '/')}`)
}

async function hasHostNearby($: Engine, file: string): Promise<boolean> {
  for (const folder of listAncestorFolders(file)) {
    const names = (await $.fs.list(folder)).map(entry => entry.name)
    const projects = names.filter(name => PROJECT.test(name)).map(name => `${folder}/${name}`)
    if (await hasHostedProject($, projects)) {
      return true
    }
    const solutions = names.filter(name => SOLUTION.test(name)).map(name => `${folder}/${name}`)
    if (solutions.length > 0) {
      const listed = await Promise.all(solutions.map(solution => listSolutionProjects($, solution, folder)))
      return hasHostedProject($, listed.flat())
    }
    if (names.includes('.git')) {
      return false
    }
  }
  return false
}

export async function isInServiceProject($: Engine, file: string): Promise<boolean> {
  return !(await isInGameProject($, file)) && (RAZOR_FILE.test(file) || (await hasHostNearby($, file)))
}
