from django.db import migrations


def restrict_rental_access(apps, schema_editor):
    CloudUser = apps.get_model("users", "CloudUser")
    Privilege = apps.get_model("privileges", "Privilege")
    AgentCommand = apps.get_model("commands", "AgentCommand")
    database = schema_editor.connection.alias

    rentals = CloudUser.objects.using(database).filter(subscription_type="RENTAL")
    for user in rentals.iterator():
        user.rdp_access = False
        user.block_main_drive = True
        user.block_control_panel = True
        user.save(update_fields=["rdp_access", "block_main_drive", "block_control_panel"])

        Privilege.objects.using(database).filter(user_id=user.pk).update(
            rdp_access=False,
            allowed_groups=[],
        )

        for command in AgentCommand.objects.using(database).filter(
            user_id=user.pk,
            status__in={"PENDING", "RETRYING"},
        ).iterator():
            if command.command_type in {"GRANT_RDP", "ADD_GROUP"}:
                command.status = "FAILED"
                command.error_message = "Blocked by the rental access policy."
                command.save(update_fields=["status", "error_message", "updated_at"])
            elif command.command_type in {
                "CREATE_WINDOWS_USER", "UPDATE_WINDOWS_USER", "APPLY_GROUP_POLICY",
            }:
                command.payload = {
                    **(command.payload or {}),
                    "rdp_access": False,
                    "grant_rdp": False,
                    "block_main_drive": True,
                    "block_control_panel": True,
                    "groups": [],
                }
                command.save(update_fields=["payload", "updated_at"])

        # Existing Windows accounts need the same restrictions applied on the
        # server. Queue this through the agent so disconnected servers receive
        # the policy the next time they check in.
        has_inflight_create = AgentCommand.objects.using(database).filter(
            user_id=user.pk,
            command_type="CREATE_WINDOWS_USER",
            status__in={"PENDING", "RUNNING", "RETRYING"},
        ).exists()
        if (
            user.target_server_id
            and user.status != "DELETED"
            and (user.status in {"ACTIVE", "SUSPENDED", "EXPIRED"} or has_inflight_create)
        ):
            username = user.windows_username or user.username
            AgentCommand.objects.using(database).create(
                user_id=user.pk,
                target_server_id=user.target_server_id,
                command_type="UPDATE_WINDOWS_USER",
                payload={
                    "username": username,
                    "rdp_access": False,
                    "block_main_drive": True,
                    "block_control_panel": True,
                },
                status="PENDING",
                priority="HIGH",
            )


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0005_clouduser_assigned_employee"),
        ("privileges", "0001_initial"),
        ("commands", "0001_initial"),
    ]

    operations = [migrations.RunPython(restrict_rental_access, migrations.RunPython.noop)]
