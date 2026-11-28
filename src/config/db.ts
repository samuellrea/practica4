import { Collection, MongoClient } from "mongodb";
import type { AlumnoModel, AsignaturaModel } from "../models/types";

// Sustituye USUARIO y PASSWORD por los de tu usuario de Atlas
const client = new MongoClient("mongodb+srv://alumno:Alumno1@cluster0.v1yo32q.mongodb.net/");

let alumnosCollection: Collection<AlumnoModel>;
let asignaturasCollection: Collection<AsignaturaModel>;

export const connectDB = async () => {
    await client.connect();

    const db = client.db("PracticaGraphQL");

    alumnosCollection = db.collection<AlumnoModel>("alumnos");
    asignaturasCollection = db.collection<AsignaturaModel>("asignaturas");

    console.log("Conectado a MongoDB Atlas");
};

export const getAlumnosCollection = () => alumnosCollection;

export const getAsignaturasCollection = () => asignaturasCollection;
