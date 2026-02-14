declare module "@trionic/cli/scaffold" {
  export interface CreateProjectOptions {
    install?: boolean;
    templateDir?: string;
    packageVersionMap?: Record<string, string>;
  }

  export interface CreateProjectResult {
    targetDir: string;
    packageName: string;
    requestedName: string;
    usedCurrentDirectory: boolean;
  }

  export function createNewProject(
    projectNameInput: string,
    cwd: string,
    options?: CreateProjectOptions,
  ): Promise<CreateProjectResult>;
}
