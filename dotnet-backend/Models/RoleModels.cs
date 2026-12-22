using System.ComponentModel.DataAnnotations;

namespace TalentAcquisition.Api.Models;

public class RoleEntity
{
    [Key]
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public List<string> Permissions { get; set; } = new();
}
