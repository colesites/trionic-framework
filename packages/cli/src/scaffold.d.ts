export interface CreateProjectOptions {
    install?: boolean;
    templateDir?: string;
}
export interface CreateProjectResult {
    targetDir: string;
    packageName: string;
    requestedName: string;
    usedCurrentDirectory: boolean;
}
export declare function createNewProject(projectNameInput: string, cwd: string, options?: CreateProjectOptions): Promise<CreateProjectResult>;
export declare function resolveTemplateDir(): Promise<string>;
