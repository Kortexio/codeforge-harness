/** @type {import('jest').Config} */
module.exports = {
	preset: 'ts-jest',
	testEnvironment: 'node',
	rootDir: '.',
	testMatch: ['<rootDir>/tests/**/*.test.ts', '<rootDir>/tests/nodejs/**/*.test.ts'],
	modulePathIgnorePatterns: ['<rootDir>/.cache/'],
	moduleFileExtensions: ['ts', 'js', 'json'],
	transform: {
		'^.+\\.tsx?$': [
			'ts-jest',
			{
				tsconfig: {
					target: 'ES2022',
					module: 'commonjs',
					moduleResolution: 'node',
					esModuleInterop: true,
					strict: true,
					skipLibCheck: true,
					resolveJsonModule: true,
				},
			},
		],
	},
	moduleNameMapper: {
		'^vscode$': '<rootDir>/packages/vscode/index.js',
	},
};
