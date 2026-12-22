# Instructions for AToMPM with Docker Compose on a Raspberry Pi

This uses the same image as [packaging/docker](../docker/README.md), and keeps accounts and models in the `users` folder of this repository instead of in the container. It also works on other computers.

The Raspberry Pi needs a 64-bit operating system: there is no 32-bit ARM version of the Node.js image. Check that `uname -m` prints `aarch64`.

## Starting AToMPM

1. Install [Docker](https://www.docker.com/) with Docker Compose.
1. Run `id -u` and `id -g`. If they don't both print `1000`, change `user` in `docker-compose.yml` to what they print.
1. In the folder with `docker-compose.yml`, run `docker compose up -d --build`. The first time, this downloads everything AToMPM needs. Run it again after updating the repository.
1. Open your browser and navigate to `http://localhost:8124/atompm`. From another computer, use the address of the Raspberry Pi instead of `localhost`.

## Reading the Logs

```
docker compose logs -f
```

## Getting Exported Files

The export buttons write to `exported_to_...` folders in the container. Copy them out before running `docker compose down`, for example:

```
docker compose cp app:/opt/atompm/exported_to_ecore .
```

## Stopping AToMPM

```
docker compose down
```
