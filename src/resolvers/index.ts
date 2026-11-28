import { ObjectId } from "mongodb";
import { GraphQLError } from "graphql";
import { getAlumnosCollection, getAsignaturasCollection } from "../config/db";
import type {
    AlumnoInput,
    AlumnoModel,
    AlumnoUpdateInput,
    AsignaturaInput,
    AsignaturaModel,
    AsignaturaUpdateInput
} from "../models/types";

const toObjectId = (id: string): ObjectId => {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
        throw new GraphQLError(`ID no válido: ${id}`);
    }
    return new ObjectId(id);
};

const toObjectIds = (ids: string[]): ObjectId[] => {
    return [...new Set(ids)].map(toObjectId);
};

const sinNulos = <T extends object>(obj: T): { [K in keyof T]?: NonNullable<T[K]> } => {
    return Object.fromEntries(
        Object.entries(obj).filter(([, valor]) => valor !== null && valor !== undefined)
    ) as { [K in keyof T]?: NonNullable<T[K]> };
};

const checkAsignaturasExisten = async (ids: ObjectId[]) => {
    if (ids.length === 0) return;
    const encontradas = await getAsignaturasCollection().countDocuments({ _id: { $in: ids } });
    if (encontradas !== ids.length) {
        throw new GraphQLError("Alguna de las asignaturas indicadas no existe");
    }
};

const checkAlumnosExisten = async (ids: ObjectId[]) => {
    if (ids.length === 0) return;
    const encontrados = await getAlumnosCollection().countDocuments({ _id: { $in: ids } });
    if (encontrados !== ids.length) {
        throw new GraphQLError("Alguno de los alumnos indicados no existe");
    }
};

export const resolvers = {

    Query: {

        alumnos: async () => {
            return await getAlumnosCollection().find().toArray();
        },

        alumno: async (_: unknown, args: { id: string }) => {
            return await getAlumnosCollection().findOne({ _id: toObjectId(args.id) });
        },

        alumnosPorEdad: async (_: unknown, args: { edad: number }) => {
            return await getAlumnosCollection().find({ edad: args.edad }).toArray();
        },

        asignaturas: async () => {
            return await getAsignaturasCollection().find().toArray();
        },

        asignatura: async (_: unknown, args: { id: string }) => {
            return await getAsignaturasCollection().findOne({ _id: toObjectId(args.id) });
        },

        asignaturasPorCurso: async (_: unknown, args: { curso: number }) => {
            return await getAsignaturasCollection().find({ curso: args.curso }).toArray();
        },

        alumnosPorAsignatura: async (_: unknown, args: { asignaturaId: string }) => {
            const asignatura = await getAsignaturasCollection().findOne({
                _id: toObjectId(args.asignaturaId)
            });
            if (!asignatura) throw new GraphQLError("La asignatura no existe");

            return await getAlumnosCollection()
                .find({ _id: { $in: asignatura.alumnos ?? [] } })
                .toArray();
        },

        asignaturasPorAlumno: async (_: unknown, args: { alumnoId: string }) => {
            const alumno = await getAlumnosCollection().findOne({
                _id: toObjectId(args.alumnoId)
            });
            if (!alumno) throw new GraphQLError("El alumno no existe");

            return await getAsignaturasCollection()
                .find({ _id: { $in: alumno.asignaturas ?? [] } })
                .toArray();
        }
    },

    Mutation: {


        crearAlumno: async (_: unknown, args: { input: AlumnoInput }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();

            const { nombre, edad, email } = args.input;
            const asignaturaIds = toObjectIds(args.input.asignaturas ?? []);

            await checkAsignaturasExisten(asignaturaIds);

            const { insertedId } = await alumnos.insertOne({
                nombre,
                edad,
                email,
                asignaturas: asignaturaIds
            });

            if (asignaturaIds.length > 0) {
                await asignaturas.updateMany(
                    { _id: { $in: asignaturaIds } },
                    { $addToSet: { alumnos: insertedId } }
                );
            }

            return await alumnos.findOne({ _id: insertedId });
        },

        actualizarAlumno: async (_: unknown, args: { id: string, input: AlumnoUpdateInput }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();
            const id = toObjectId(args.id);

            const actual = await alumnos.findOne({ _id: id });
            if (!actual) return null;

            const { asignaturas: nuevasAsignaturas, ...datos } = args.input;
            const cambios: Partial<AlumnoModel> = sinNulos(datos);

            if (nuevasAsignaturas) {
                const nuevasIds = toObjectIds(nuevasAsignaturas);
                await checkAsignaturasExisten(nuevasIds);

                const antes = (actual.asignaturas ?? []).map(a => a.toString());
                const despues = nuevasIds.map(a => a.toString());

                const anadidas = nuevasIds.filter(a => !antes.includes(a.toString()));
                const quitadas = (actual.asignaturas ?? []).filter(a => !despues.includes(a.toString()));

                if (anadidas.length > 0) {
                    await asignaturas.updateMany(
                        { _id: { $in: anadidas } },
                        { $addToSet: { alumnos: id } }
                    );
                }
                if (quitadas.length > 0) {
                    await asignaturas.updateMany(
                        { _id: { $in: quitadas } },
                        { $pull: { alumnos: id } }
                    );
                }

                cambios.asignaturas = nuevasIds;
            }

            if (Object.keys(cambios).length === 0) return actual;

            return await alumnos.findOneAndUpdate(
                { _id: id },
                { $set: cambios },
                { returnDocument: "after" }
            );
        },

        eliminarAlumno: async (_: unknown, args: { id: string }) => {
            const id = toObjectId(args.id);

            const eliminado = await getAlumnosCollection().findOneAndDelete({ _id: id });

            if (eliminado) {
                await getAsignaturasCollection().updateMany(
                    { alumnos: id },
                    { $pull: { alumnos: id } }
                );
            }

            return eliminado;
        },


        crearAsignatura: async (_: unknown, args: { input: AsignaturaInput }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();

            const { nombre, creditos, curso } = args.input;
            const alumnoIds = toObjectIds(args.input.alumnos ?? []);

            await checkAlumnosExisten(alumnoIds);

            const { insertedId } = await asignaturas.insertOne({
                nombre,
                creditos,
                curso,
                alumnos: alumnoIds
            });

            if (alumnoIds.length > 0) {
                await alumnos.updateMany(
                    { _id: { $in: alumnoIds } },
                    { $addToSet: { asignaturas: insertedId } }
                );
            }

            return await asignaturas.findOne({ _id: insertedId });
        },

        actualizarAsignatura: async (_: unknown, args: { id: string, input: AsignaturaUpdateInput }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();
            const id = toObjectId(args.id);

            const actual = await asignaturas.findOne({ _id: id });
            if (!actual) return null;

            const { alumnos: nuevosAlumnos, ...datos } = args.input;
            const cambios: Partial<AsignaturaModel> = sinNulos(datos);

            if (nuevosAlumnos) {
                const nuevosIds = toObjectIds(nuevosAlumnos);
                await checkAlumnosExisten(nuevosIds);

                const antes = (actual.alumnos ?? []).map(a => a.toString());
                const despues = nuevosIds.map(a => a.toString());

                const anadidos = nuevosIds.filter(a => !antes.includes(a.toString()));
                const quitados = (actual.alumnos ?? []).filter(a => !despues.includes(a.toString()));

                if (anadidos.length > 0) {
                    await alumnos.updateMany(
                        { _id: { $in: anadidos } },
                        { $addToSet: { asignaturas: id } }
                    );
                }
                if (quitados.length > 0) {
                    await alumnos.updateMany(
                        { _id: { $in: quitados } },
                        { $pull: { asignaturas: id } }
                    );
                }

                cambios.alumnos = nuevosIds;
            }

            if (Object.keys(cambios).length === 0) return actual;

            return await asignaturas.findOneAndUpdate(
                { _id: id },
                { $set: cambios },
                { returnDocument: "after" }
            );
        },

        eliminarAsignatura: async (_: unknown, args: { id: string }) => {
            const id = toObjectId(args.id);

            const eliminada = await getAsignaturasCollection().findOneAndDelete({ _id: id });

            if (eliminada) {
                await getAlumnosCollection().updateMany(
                    { asignaturas: id },
                    { $pull: { asignaturas: id } }
                );
            }

            return eliminada;
        },


        matricularAlumno: async (_: unknown, args: { alumnoId: string, asignaturaId: string }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();

            const alumnoId = toObjectId(args.alumnoId);
            const asignaturaId = toObjectId(args.asignaturaId);

            if (!(await alumnos.findOne({ _id: alumnoId }))) {
                throw new GraphQLError("El alumno no existe");
            }
            if (!(await asignaturas.findOne({ _id: asignaturaId }))) {
                throw new GraphQLError("La asignatura no existe");
            }

            await alumnos.updateOne({ _id: alumnoId }, { $addToSet: { asignaturas: asignaturaId } });
            await asignaturas.updateOne({ _id: asignaturaId }, { $addToSet: { alumnos: alumnoId } });

            return await alumnos.findOne({ _id: alumnoId });
        },

        desmatricularAlumno: async (_: unknown, args: { alumnoId: string, asignaturaId: string }) => {
            const alumnos = getAlumnosCollection();
            const asignaturas = getAsignaturasCollection();

            const alumnoId = toObjectId(args.alumnoId);
            const asignaturaId = toObjectId(args.asignaturaId);

            if (!(await alumnos.findOne({ _id: alumnoId }))) {
                throw new GraphQLError("El alumno no existe");
            }
            if (!(await asignaturas.findOne({ _id: asignaturaId }))) {
                throw new GraphQLError("La asignatura no existe");
            }

            await alumnos.updateOne({ _id: alumnoId }, { $pull: { asignaturas: asignaturaId } });
            await asignaturas.updateOne({ _id: asignaturaId }, { $pull: { alumnos: alumnoId } });

            return await alumnos.findOne({ _id: alumnoId });
        }
    },

    AlumnoT: {
        asignaturas: async (parent: AlumnoModel) => {
            return await getAsignaturasCollection()
                .find({ _id: { $in: parent.asignaturas ?? [] } })
                .toArray();
        }
    },

    AsignaturaT: {
        alumnos: async (parent: AsignaturaModel) => {
            return await getAlumnosCollection()
                .find({ _id: { $in: parent.alumnos ?? [] } })
                .toArray();
        }
    }
};
